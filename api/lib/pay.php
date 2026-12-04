<?php
/* ==========================================================================
   Furniworld — Step 7: ONLINE PAYMENT (UPI / QR) with proof of payment.
   The money is never "detected" by the website: the customer pays with their own UPI app, then sends the transaction ID and a
   screenshot. The admin compares them with the bank / UPI app and only then sets the payment to "Paid".
     fw_pay_ready()                 is online payment switched on (UPI ID or QR set in Settings) and the database prepared?
     fw_pay_view($order)            what the private payment page may show
     fw_pay_submit_proof(...)       transaction ID + screenshot from the customer
     fw_pay_cancel($token)          the customer cancels (only while nothing has been sent)
     fw_pay_expire_stale()          unpaid online orders older than FW_PAY_HOLD_HOURS are cancelled and the stock returned
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/orders.php';
require_once __DIR__ . '/forms.php';

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

const FW_PAY_HOLD_HOURS     = 24;      // an online order that gets no proof of payment is cancelled after this long
const FW_PAY_PROOF_MAX_MB   = 5;
const FW_PAY_PROOFS_PER_IP  = 10;      // proof uploads per visitor connection per 10 minutes

function fw_pay_settings(): array {
  $o = ['upiId' => '', 'upiName' => '', 'payQr' => '', 'payNote' => ''];
  foreach (db_all("SELECT setting_key, setting_val FROM site_settings WHERE setting_key IN ('upiId','upiName','payQr','payNote')") as $r) $o[$r['setting_key']] = trim((string)$r['setting_val']);
  return $o;
}
/** why online payment is (not) available: 'ok' | 'database' (step7 SQL not run) | 'settings' (no UPI ID / QR saved in Settings) */
function fw_pay_status(): string {
  try { db_val('SELECT pay_token FROM orders LIMIT 1'); } catch (Throwable $e) { return 'database'; }
  $s = fw_pay_settings();
  return ($s['upiId'] !== '' || $s['payQr'] !== '') ? 'ok' : 'settings';
}
/** switched on = a UPI ID or a QR image is set in Settings, and database/step7-online-payment.sql has been run */
function fw_pay_ready(): bool { return fw_pay_status() === 'ok'; }

function fw_pay_order(string $token): ?array {
  if (!preg_match('/^[a-f0-9]{48}$/', $token)) return null;
  $o = db_row('SELECT *, UNIX_TIMESTAMP(pay_expires) AS exp_ts FROM orders WHERE pay_token = ?', [$token]);
  return $o ?: null;
}
/** awaiting = nothing sent yet | proof = screenshot sent, admin to verify | paid | cancelled */
function fw_pay_state(array $o): string {
  if ((string)$o['order_status'] === 'Cancelled') return 'cancelled';
  if ((string)$o['payment_status'] === 'Paid') return 'paid';
  if (trim((string)($o['pay_proof'] ?? '')) !== '') return 'proof';
  return 'awaiting';
}
function fw_pay_amount($total): string { return number_format((float)$total, 2, '.', ''); }

/** the UPI link inside the QR code: payee, exact amount, order number (the customer's UPI app pre-fills them) */
function fw_pay_upi_link(array $s, array $o): string {
  if ($s['upiId'] === '') return '';
  $name = $s['upiName'] !== '' ? $s['upiName'] : 'Furniworld';
  return 'upi://pay?pa=' . rawurlencode($s['upiId']) . '&pn=' . rawurlencode($name) . '&am=' . fw_pay_amount($o['total']) . '&cu=INR&tn=' . rawurlencode('Order ' . $o['order_code']);
}

function fw_pay_view(array $o): array {
  $s = fw_pay_settings(); $state = fw_pay_state($o);
  $first = trim((string)explode(' ', trim((string)$o['customer_name']))[0]);
  return [
    'orderId' => $o['order_code'], 'name' => $first, 'total' => fw_num($o['total']), 'amount' => fw_pay_amount($o['total']), 'state' => $state,
    'expiresAt' => !empty($o['exp_ts']) ? gmdate('c', (int)$o['exp_ts']) : null,
    'upiId' => $s['upiId'], 'upiName' => $s['upiName'], 'payQr' => $s['payQr'], 'payNote' => $s['payNote'], 'upiLink' => fw_pay_upi_link($s, $o),
    'txn' => $state === 'proof' || $state === 'paid' ? (string)($o['pay_txn'] ?? '') : '',
    'canUpload' => in_array($state, ['awaiting', 'proof'], true),
    'canCancel' => $state === 'awaiting' && (string)$o['order_status'] === 'Pending',
  ];
}

/** put the items of an order back on the shelf (call inside a transaction, once) */
function fw_pay_restock(int $orderId): void {
  foreach (db_all('SELECT product_id, qty FROM order_items WHERE order_id = ? AND product_id IS NOT NULL ORDER BY product_id', [$orderId]) as $it)
    db_exec('UPDATE products SET quantity = quantity + ? WHERE id = ?', [(int)$it['qty'], (int)$it['product_id']]);
}

/* ------------------------------------------------------------------ proof of payment */
function fw_pay_store_proof(array $f): string {
  $root = realpath(FW_ROOT) ?: FW_ROOT;
  $dir  = $root . '/storage/payments';
  if (!is_dir($dir) && !@mkdir($dir, 0750, true) && !is_dir($dir)) throw new RuntimeException('Cannot create ' . $dir);
  $name = date('Ymd') . '-' . bin2hex(random_bytes(8)) . '-' . $f['safe'];
  if (!@move_uploaded_file($f['tmp'], $dir . '/' . $name)) throw new RuntimeException('Cannot save the uploaded file');
  @chmod($dir . '/' . $name, 0640);
  return 'payments/' . $name;
}
function fw_pay_drop_proof($path): void {
  $path = (string)$path;
  if (!preg_match('#^payments/\d{8}-[a-f0-9]{16}-[A-Za-z0-9._-]+$#', $path)) return;
  $f = (realpath(FW_ROOT) ?: FW_ROOT) . '/storage/' . $path;
  if (is_file($f)) @unlink($f);
}

/** @return array the order row after saving. Throws FwInvalid with a message that is safe to show. */
function fw_pay_submit_proof(string $token, string $txnIn, string $ip): array {
  $recent = 0;
  try { $recent = (int)db_val("SELECT COUNT(*) FROM audit_log WHERE action = 'pay_proof_submitted' AND ip = ? AND created_at > (NOW() - INTERVAL 10 MINUTE)", [$ip]); } catch (Throwable $e) { }
  if ($recent >= FW_PAY_PROOFS_PER_IP) throw new FwOrderProblem('Too many uploads from this connection. Please try again in a few minutes, or call us on +91 91046 24488', 429, 'rate');

  $txn = strtoupper(trim($txnIn));
  if (!preg_match('/^[A-Z0-9][A-Z0-9_\/-]{5,39}$/', $txn)) throw new FwInvalid('Enter the transaction ID from your UPI app (6 to 40 letters or numbers)', 'txn');
  $f = fw_form_file('proof', true, 'payment screenshot', FW_PAY_PROOF_MAX_MB);
  if (!in_array($f['ext'], ['jpg', 'jpeg', 'png', 'pdf'], true)) throw new FwInvalid('The payment proof must be a JPG, PNG or PDF file', 'proof');

  $stored = null;
  try {
    $o = db_transaction(function () use ($token, $txn, $f, &$stored) {
      if (!preg_match('/^[a-f0-9]{48}$/', $token)) throw new FwNotFound('This payment link is not valid');
      $o = db_row('SELECT * FROM orders WHERE pay_token = ? FOR UPDATE', [$token]);
      if (!$o) throw new FwNotFound('This payment link is not valid');
      $st = fw_pay_state($o);
      if ($st === 'cancelled') throw new FwInvalid('This order has been cancelled, so payment details can no longer be added. Please call us on +91 91046 24488');
      if ($st === 'paid')      throw new FwInvalid('Your payment has already been confirmed. Thank you!');
      if (db_val('SELECT id FROM orders WHERE pay_txn = ? AND id <> ?', [$txn, (int)$o['id']]) !== null)
        throw new FwInvalid('This transaction ID has already been used for another order. Please check it, or call us on +91 91046 24488', 'txn');
      $stored = fw_pay_store_proof($f);
      db_exec('UPDATE orders SET pay_txn = ?, pay_proof = ?, pay_proof_at = NOW() WHERE id = ?', [$txn, $stored, (int)$o['id']]);
      fw_pay_drop_proof($o['pay_proof'] ?? '');            // a corrected proof replaces the earlier one
      return db_row('SELECT * FROM orders WHERE id = ?', [(int)$o['id']]);
    });
  } catch (Throwable $e) {
    if ($stored !== null) fw_pay_drop_proof($stored);       // never keep a file that has no order row
    if ($e instanceof PDOException && db_is_duplicate($e)) throw new FwInvalid('This transaction ID has already been used for another order. Please check it, or call us on +91 91046 24488', 'txn');
    throw $e;
  }
  audit(null, 'pay_proof_submitted', 'orders', (int)$o['id'], ['code' => $o['order_code']]);
  fw_pay_mail_proof($o, $txn, $f);
  return $o;
}

/** the customer cancels: allowed only while nothing has been sent and the order is still Pending */
function fw_pay_cancel(string $token): array {
  $o = db_transaction(function () use ($token) {
    if (!preg_match('/^[a-f0-9]{48}$/', $token)) throw new FwNotFound('This payment link is not valid');
    $o = db_row('SELECT * FROM orders WHERE pay_token = ? FOR UPDATE', [$token]);
    if (!$o) throw new FwNotFound('This payment link is not valid');
    if (fw_pay_state($o) !== 'awaiting' || (string)$o['order_status'] !== 'Pending')
      throw new FwInvalid('This order can no longer be cancelled online. Please call us on +91 91046 24488');
    fw_pay_restock((int)$o['id']);
    db_exec("UPDATE orders SET order_status = 'Cancelled', payment_status = 'Cancelled' WHERE id = ?", [(int)$o['id']]);
    return $o;
  });
  audit(null, 'pay_order_cancelled_by_customer', 'orders', (int)$o['id'], ['code' => $o['order_code']]);
  try { fw_order_status_mail((int)$o['id'], 'Cancelled', 'You cancelled this order before paying.'); } catch (Throwable $e) { error_log('[furniworld pay] cancel mail: ' . $e->getMessage()); }
  return $o;
}

/** unpaid online orders (no proof sent) older than the hold time: cancel them and put the stock back. Never throws. */
function fw_pay_expire_stale(): void {
  try {
    $ids = db_all("SELECT id FROM orders WHERE payment_method = 'upi' AND payment_status = 'Pending' AND order_status = 'Pending'
                   AND (pay_proof IS NULL OR pay_proof = '') AND pay_expires IS NOT NULL AND pay_expires < NOW() ORDER BY id LIMIT 25");
  } catch (Throwable $e) { return; }                         // step7 SQL not run yet
  foreach ($ids as $r) {
    $id = (int)$r['id'];
    try {
      $done = db_transaction(function () use ($id): bool {
        $o = db_row('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$id]);
        if (!$o || (string)$o['order_status'] !== 'Pending' || (string)$o['payment_status'] !== 'Pending' || trim((string)($o['pay_proof'] ?? '')) !== '') return false;
        fw_pay_restock($id);
        db_exec("UPDATE orders SET order_status = 'Cancelled', payment_status = 'Cancelled' WHERE id = ?", [$id]);
        return true;
      });
      if ($done) {
        audit(null, 'pay_order_expired', 'orders', $id, null);
        fw_order_status_mail($id, 'Cancelled', 'We did not receive your payment within ' . FW_PAY_HOLD_HOURS . ' hours, so the order was cancelled automatically. You are welcome to place it again.');
      }
    } catch (Throwable $e) { error_log('[furniworld pay] expire order ' . $id . ': ' . $e->getMessage()); }
  }
}

/* ------------------------------------------------------------------ e-mails */
/** the team (sales@, info@ copied) gets the proof attached; the customer gets a short "we received it" mail. Never throws. */
function fw_pay_mail_proof(array $o, string $txn, array $f): void {
  try {
    require_once __DIR__ . '/mail.php';
    $cfg = fw_load_config();
    $info = (string)$cfg['boxes']['info']; $sales = (string)($cfg['boxes'][$cfg['routes']['checkout'] ?? 'sales'] ?? $info);
    $h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    $amount = fw_money($o['total']);
    $text = "Payment details received (NOT yet verified)\nOrder: " . $o['order_code'] . "\nCustomer: " . $o['customer_name'] . ' · ' . $o['customer_phone'] . ' · ' . $o['customer_email']
          . "\nAmount to receive: " . $amount . "\nTransaction ID: " . $txn . "\n\nCheck your bank / UPI app for this exact amount and transaction ID, then set the payment to Paid in the admin panel (Orders).\n";
    $html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:640px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden">'
          . '<div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world</div><div style="padding:20px 22px;font-size:14px;line-height:1.6">'
          . '<h2 style="margin:0 0 12px;font-size:17px">Payment details received — please verify</h2>'
          . '<p>Order <b>' . $h($o['order_code']) . '</b> · ' . $h($o['customer_name']) . ' · ' . $h($o['customer_phone']) . '</p>'
          . '<p>Amount to receive: <b>' . $h($amount) . '</b><br>Transaction ID: <b>' . $h($txn) . '</b></p>'
          . '<p style="color:#b24a3a"><b>This is not confirmed money.</b> Check your bank / UPI app for this exact amount and transaction ID, then set the payment to <b>Paid</b> in the admin panel.</p></div></div>';
    fwm_send_logged($cfg, 'pay_proof_team', (int)$o['id'], $sales, $sales !== $info ? [$info] : [], '[' . $cfg['site_name'] . '] Payment proof — Order ' . $o['order_code'] . ' — ' . $amount, $text, $html,
                    [['name' => $f['safe'], 'data' => $f['data']]], (string)$o['customer_email'], (string)$o['customer_name']);

    $ct = 'Dear ' . $o['customer_name'] . ",\n\nThank you! We have received your payment details for order " . $o['order_code'] . " (transaction ID " . $txn . ").\nOur team will verify the payment and contact you shortly to confirm your order.\n\nFor any help, call/WhatsApp +91 91046 24488 / +91 87807 07606 or write to " . $info . ".\n";
    $ch = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:600px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden"><div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world</div>'
        . '<div style="padding:20px 22px;font-size:14px;line-height:1.6"><p>Dear ' . $h($o['customer_name']) . ',</p><p>Thank you! We have received your payment details for order <b>' . $h($o['order_code']) . '</b> (transaction ID <b>' . $h($txn) . '</b>).</p>'
        . '<p>Our team will verify the payment and contact you shortly to confirm your order.</p><p style="font-size:13px">Need help? Call / WhatsApp <b>+91 91046 24488</b> / <b>+91 87807 07606</b> or write to ' . $h($info) . '.</p></div></div>';
    fwm_send_logged($cfg, 'pay_proof_customer', (int)$o['id'], (string)$o['customer_email'], [], '[' . $cfg['site_name'] . '] We received your payment details — Order ' . $o['order_code'], $ct, $ch, [], $info, (string)$cfg['site_name']);
  } catch (Throwable $e) { error_log('[furniworld pay] proof mail: ' . $e->getMessage()); }
}