<?php
/* ==========================================================================
   Furniworld — STEP 5: orders & checkout, all decided on the SERVER.
   The browser only sends WHAT the visitor chose (product ids, quantities, option labels) and WHO they are.
   Prices, discounts, shipping, tax, stock and the order number are all worked out here, inside one transaction.

     fw_place_order($body, $ip)      validate -> lock stock -> price -> save customer/order/items -> returns the order
     fw_order_send_mails($order)     confirmation to the sales mailbox + to the customer (call AFTER the response is sent)
     fw_orders() / fw_customers()    read-only lists for the admin panel
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/catalog.php';
require_once __DIR__ . '/options.php';

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

const FW_ORDER_MAX_PER_IP_HOUR   = 8;     // orders from one IP address in an hour
const FW_ORDER_MAX_PER_EMAIL_DAY = 10;    // orders for one e-mail address in a day
const FW_ORDER_MAX_LINES         = 30;    // different items in one order

/** A problem the visitor can understand: wrong stock, price changed, too many orders ... ($http = status, $code = machine name) */
class FwOrderProblem extends Exception {
  public $http; public $codeName; public $extra;
  public function __construct(string $message, int $http = 409, string $codeName = 'changed', array $extra = []) {
    parent::__construct($message); $this->http = $http; $this->codeName = $codeName; $this->extra = $extra;
  }
}

/* ------------------------------------------------------------------ small helpers */
/** ₹1,25,000 (Indian digit grouping) */
function fw_money($n): string {
  $v = (int)round((float)$n); $neg = $v < 0; $s = (string)abs($v);
  if (strlen($s) > 3) {
    $rest = substr($s, 0, -3); $last = substr($s, -3);
    $rest = (string)preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest);
    $s = $rest . ',' . $last;
  }
  return ($neg ? '-' : '') . '₹' . $s;
}
function fw_dec($v): string { return number_format((float)$v, 2, '.', ''); }

/* ------------------------------------------------------------------ input validation */
/** the same rules as the checkout form in the browser (js/ui.js F.check), now enforced on the server */
function fw_order_customer($in): array {
  if (!is_array($in)) throw new FwInvalid('Customer details are missing', 'customer');
  $name = (string)fw_text($in, 'name', 'Name', 80, true);
  if (fw_strlen($name) < 2) throw new FwInvalid('Enter your full name', 'name');

  $rawPhone = (string)fw_text($in, 'phone', 'Phone', 20, true);
  $compact  = (string)preg_replace('/[\s-]+/', '', $rawPhone);
  if (!preg_match('/^(?:\+?91)?([6-9][0-9]{9})$/', $compact, $m)) throw new FwInvalid('Enter a valid 10-digit Indian mobile number', 'phone');

  $email = (string)fw_email_in($in, 'email', 'Email', true);
  if (strlen($email) > 120) throw new FwInvalid('Email is too long (maximum 120 characters)', 'email');

  $pin = (string)fw_text($in, 'pincode', 'Pincode', 6, true);
  if (!preg_match('/^[0-9]{6}$/', $pin)) throw new FwInvalid('Pincode must be 6 digits', 'pincode');

  return [
    'name'     => $name,
    'phone'    => $m[1],
    'email'    => $email,
    'address1' => (string)fw_text($in, 'address1', 'Address line 1', 150, true),
    'address2' => (string)(fw_text($in, 'address2', 'Address line 2', 150) ?? ''),
    'landmark' => (string)(fw_text($in, 'landmark', 'Landmark', 100) ?? ''),
    'area'     => (string)fw_text($in, 'area', 'Area', 100, true),
    'pincode'  => $pin,
    'city'     => (string)fw_text($in, 'city', 'City', 80, true),
    'state'    => (string)fw_text($in, 'state', 'State', 60, true),
  ];
}

/** cart lines from the browser -> clean [ ['id','qty','sel','size','note'], ... ]  (NO prices are read from the browser) */
function fw_order_items($raw): array {
  if (!is_array($raw) || !$raw) throw new FwInvalid('Your cart is empty', 'items');
  if (count($raw) > FW_ORDER_MAX_LINES) throw new FwInvalid('Too many different items in one order (maximum ' . FW_ORDER_MAX_LINES . '). Please place two orders', 'items');
  $out = [];
  foreach (array_values($raw) as $it) {
    if (!is_array($it)) throw new FwInvalid('Your cart could not be read. Please refresh the page and try again', 'items');
    $id = $it['id'] ?? null;
    if (is_string($id) && ctype_digit($id)) $id = (int)$id;
    if (!is_int($id) || $id < 1) throw new FwInvalid('Your cart contains an unknown product. Please refresh the page', 'items');
    $qty = $it['qty'] ?? null;
    if (is_string($qty) && ctype_digit($qty)) $qty = (int)$qty;
    if (!is_int($qty) || $qty < 1 || $qty > 99) throw new FwInvalid('Quantity must be between 1 and 99', 'items');

    $sel = $it['sel'] ?? [];
    if (!is_array($sel) || count($sel) > 25) throw new FwInvalid('Your cart options could not be read. Please refresh the page', 'items');
    $clean = [];
    foreach ($sel as $k => $v) {
      $k = (string)$k;
      if (!is_string($v) || fw_strlen($k) > 200 || fw_strlen($v) > 200) throw new FwInvalid('Your cart options could not be read. Please refresh the page', 'items');
      $clean[$k] = $v;
    }

    $size = $it['size'] ?? null;
    if ($size !== null) {
      if (!is_array($size)) throw new FwInvalid('Enter a valid custom size', 'items');
      $sz = [];
      foreach (['l', 'w', 'h'] as $d) {
        $v = $size[$d] ?? null;
        if (is_string($v)) $v = trim($v);
        if (!is_numeric($v) || (float)$v <= 0 || (float)$v > 2000) throw new FwInvalid('Enter a valid custom size (length, width and height in cm)', 'items');
        $sz[$d] = (float)$v;
      }
      $size = $sz;
    }
    $out[] = ['id' => $id, 'qty' => $qty, 'sel' => $clean, 'size' => $size, 'note' => (string)(fw_text($it, 'note', 'Note', 300) ?? '')];
  }
  return $out;
}

/** ORD + yymmdd + 4 random digits, e.g. FW2612024817 (random on purpose: sequential numbers would tell competitors your volume) */
function fw_order_code(): string { return 'FW' . date('ymd') . str_pad((string)random_int(0, 9999), 4, '0', STR_PAD_LEFT); }

/* ------------------------------------------------------------------ placing an order */
/**
 * @param array $body  decoded JSON from the browser: requestId, customer{}, items[], expectTotal
 * @return array       the saved order (see fw_order_load) + 'duplicate' => true when this exact request was already saved
 * @throws FwInvalid (422)  FwOrderProblem (409/429)
 */
function fw_place_order(array $body, string $ip): array {
  $rid = $body['requestId'] ?? '';
  if (!is_string($rid) || !preg_match('/^[a-f0-9]{32}$/', $rid)) throw new FwInvalid('Your checkout session is not valid. Please refresh the page', 'requestId');
  $customer = fw_order_customer($body['customer'] ?? null);
  $items    = fw_order_items($body['items'] ?? null);
  $method   = (($body['paymentMethod'] ?? 'cod') === 'upi') ? 'upi' : 'cod';
  if ($method === 'upi') {
    require_once __DIR__ . '/pay.php';
    if (!fw_pay_ready()) throw new FwInvalid('Online payment is not available right now. Please choose Cash on Delivery', 'paymentMethod');
    fw_pay_expire_stale();                                  // unpaid online orders free their stock first
  }
  $expect   = (isset($body['expectTotal']) && (is_int($body['expectTotal']) || is_float($body['expectTotal']))) ? (float)$body['expectTotal'] : null;

  /* the same checkout request again (double click, retry after a slow network): return the order that already exists */
  $dup = db_val('SELECT id FROM orders WHERE request_id = ?', [$rid]);
  if ($dup !== null) { $o = fw_order_load((int)$dup); $o['duplicate'] = true; return $o; }

  /* abuse limits (counted from saved orders) */
  if ((int)db_val('SELECT COUNT(*) FROM orders WHERE ip = ? AND created_at > (NOW() - INTERVAL 1 HOUR)', [$ip]) >= FW_ORDER_MAX_PER_IP_HOUR)
    throw new FwOrderProblem('Too many orders from this connection. Please call us on +91 91046 24488 to place more orders', 429, 'rate');
  if ((int)db_val('SELECT COUNT(*) FROM orders WHERE customer_email = ? AND created_at > (NOW() - INTERVAL 1 DAY)', [$customer['email']]) >= FW_ORDER_MAX_PER_EMAIL_DAY)
    throw new FwOrderProblem('Too many orders for this email address today. Please call us on +91 91046 24488', 429, 'rate');

  try {
    $orderId = db_transaction(function () use ($customer, $items, $expect, $rid, $ip, $method): int {
      /* 1. lock the products being bought (always in id order, so two shoppers can never deadlock) */
      $ids = array_values(array_unique(array_column($items, 'id'))); sort($ids);
      $ph  = db_placeholders(count($ids));
      $prods = [];
      foreach (db_all("SELECT id, name, price, discount_price, quantity, status, category_id FROM products WHERE id IN ($ph) ORDER BY id FOR UPDATE", $ids) as $r) $prods[(int)$r['id']] = $r;

      $want = [];
      foreach ($items as $it) $want[$it['id']] = ($want[$it['id']] ?? 0) + $it['qty'];
      foreach ($ids as $pid) {
        if (!isset($prods[$pid]) || $prods[$pid]['status'] !== 'Active')
          throw new FwOrderProblem('An item in your cart is no longer available. Please review your cart', 409, 'changed');
        $have = (int)$prods[$pid]['quantity'];
        if ($want[$pid] > $have) {
          $nm = (string)$prods[$pid]['name'];
          throw new FwOrderProblem($have <= 0 ? "\"$nm\" is out of stock" : "Only $have of \"$nm\" left in stock", 409, 'stock');
        }
      }

      /* 2. the data the price depends on */
      $catIds = array_values(array_unique(array_map(function ($p) { return (int)$p['category_id']; }, $prods)));
      $cats = [];
      foreach (db_all('SELECT id, name, image FROM categories WHERE id IN (' . db_placeholders(count($catIds)) . ')', $catIds) as $r) $cats[(int)$r['id']] = $r;
      $imgs = [];
      foreach (db_all("SELECT product_id, path FROM product_images WHERE product_id IN ($ph) ORDER BY product_id, sort_order, id", $ids) as $r)
        if (!isset($imgs[(int)$r['product_id']])) $imgs[(int)$r['product_id']] = (string)$r['path'];
      $optRows = fw_group(db_all("SELECT product_id, option_name, choices, price_addons FROM product_options WHERE product_id IN ($ph) ORDER BY product_id, id", $ids), 'product_id');

      $S = [];
      foreach (db_all("SELECT setting_key, setting_val FROM site_settings WHERE setting_key IN ('shippingFlat','freeShippingAbove','taxPercent')") as $r) $S[$r['setting_key']] = (float)$r['setting_val'];
      /* identical to Shop.totals() in js/store.js, including its "0 means use the default" behaviour */
      $freeAbove = !empty($S['freeShippingAbove']) ? $S['freeShippingAbove'] : 50000.0;
      $flat      = !empty($S['shippingFlat'])      ? $S['shippingFlat']      : 1500.0;
      $taxPct    = !empty($S['taxPercent'])        ? $S['taxPercent']        : 18.0;

      /* 3. price every line */
      $lines = []; $sub = 0.0; $tot = 0.0;
      foreach ($items as $it) {
        $p    = $prods[$it['id']];
        $name = (string)$p['name'];
        $price = (float)$p['price'];
        $disc  = $p['discount_price'] === null ? 0.0 : (float)$p['discount_price'];
        $base  = fw_opt_base($price, $disc);
        $cat   = (string)($cats[(int)$p['category_id']]['name'] ?? '');
        $cfg   = fw_opt_config(fw_options_text($optRows[$it['id']] ?? []), $name, $cat);
        $res   = fw_opt_resolve($cfg, $base, $it['sel'], $it['size'], $name);
        $unitSale = $base + $res['extra'];
        $unitMrp  = $price + $res['extra'];
        $sub += $unitMrp * $it['qty'];
        $tot += $unitSale * $it['qty'];
        $img = $imgs[$it['id']] ?? (string)($cats[(int)$p['category_id']]['image'] ?? '');
        $lines[] = ['pid' => $it['id'], 'name' => $name, 'image' => $img, 'qty' => $it['qty'], 'mrp' => $unitMrp, 'sale' => $unitSale,
                    'options' => $res['text'], 'size' => $res['sizeText'], 'note' => $it['note']];
      }
      $ship  = $tot >= $freeAbove ? 0.0 : $flat;
      $total = $tot + $ship;
      $tax   = floor($tot * $taxPct / (100 + $taxPct) + 0.5);

      /* the visitor saw a total on screen: if the real one is different (price or option changed meanwhile), stop and tell them */
      if ($expect !== null && abs($expect - $total) > 0.5)
        throw new FwOrderProblem('Some prices have changed since you added these items. Please review your cart', 409, 'changed', ['total' => $total]);

      /* 4. customer (same phone or same e-mail = same customer; the order keeps its own copy of the details anyway) */
      $c = $customer;
      $cust = db_row('SELECT id FROM customers WHERE phone = ? OR email = ? ORDER BY id LIMIT 1', [$c['phone'], $c['email']]);
      $vals = [$c['name'], $c['phone'], $c['email'], $c['address1'], $c['address2'], $c['landmark'], $c['area'], $c['pincode'], $c['city'], $c['state']];
      if ($cust) {
        $cid = (int)$cust['id'];
        db_exec('UPDATE customers SET name=?, phone=?, email=?, address1=?, address2=?, landmark=?, area=?, pincode=?, city=?, state=? WHERE id=?', array_merge($vals, [$cid]));
      } else {
        db_exec('INSERT INTO customers (name, phone, email, address1, address2, landmark, area, pincode, city, state) VALUES (?,?,?,?,?,?,?,?,?,?)', $vals);
        $cid = db_insert_id();
      }

      /* 5. the order (a rare order-number clash just draws another number) */
      $oid = 0;
      for ($try = 0; $try < 6 && $oid === 0; $try++) {
        try {
          db_exec('INSERT INTO orders (order_code, request_id, customer_id, customer_name, customer_phone, customer_email, customer_address1, customer_address2, customer_landmark,
                                       customer_area, customer_pincode, customer_city, customer_state, subtotal, discount, shipping, total, tax, ip)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            array_merge([fw_order_code(), $rid, $cid], $vals, [fw_dec($sub), fw_dec($sub - $tot), fw_dec($ship), fw_dec($total), fw_dec($tax), $ip]));
          $oid = db_insert_id();
        } catch (PDOException $e) {
          if (!db_is_duplicate($e)) throw $e;
          if (strpos((string)($e->errorInfo[2] ?? ''), 'uq_orders_request') !== false) throw $e;   // same checkout sent twice at once: handled below
        }
      }
      if ($oid === 0) throw new RuntimeException('Could not allocate an order number');

      /* 6. the items (a snapshot of name, picture and price) and the stock */
      foreach ($lines as $l) {
        db_exec('INSERT INTO order_items (order_id, product_id, product_name, product_image, qty, mrp, sale_price, options_text, custom_size, note) VALUES (?,?,?,?,?,?,?,?,?,?)',
          [$oid, $l['pid'], $l['name'], $l['image'], $l['qty'], fw_dec($l['mrp']), fw_dec($l['sale']), $l['options'], $l['size'], $l['note']]);
      }
      foreach ($want as $pid => $q) {
        if (db_exec('UPDATE products SET quantity = quantity - ? WHERE id = ? AND quantity >= ?', [$q, $pid, $q]) !== 1)
          throw new FwOrderProblem('An item in your cart just went out of stock. Please review your cart', 409, 'stock');
      }
      if ($method === 'upi')      // online payment: a private payment link (random token) and the time after which an unpaid order is cancelled
        db_exec("UPDATE orders SET payment_method = 'upi', pay_token = ?, pay_expires = (NOW() + INTERVAL " . FW_PAY_HOLD_HOURS . " HOUR) WHERE id = ?", [bin2hex(random_bytes(24)), $oid]);
      return $oid;
    });
  } catch (PDOException $e) {
    if (db_is_duplicate($e)) {                       // the identical request won the race: give back ITS order
      $dup = db_val('SELECT id FROM orders WHERE request_id = ?', [$rid]);
      if ($dup !== null) { $o = fw_order_load((int)$dup); $o['duplicate'] = true; return $o; }
    }
    throw $e;
  }

  $order = fw_order_load($orderId);
  $order['duplicate'] = false;
  audit(null, 'order_placed', 'orders', $orderId, ['code' => $order['orderId'], 'total' => $order['total'], 'items' => count($order['items'])]);
  return $order;
}

/** one saved order in the shape the checkout, the e-mails and the confirmation page use */
function fw_order_load(int $id): array {
  $o = db_row('SELECT * FROM orders WHERE id = ?', [$id]);
  if (!$o) throw new FwNotFound('Order not found');
  $items = [];
  foreach (db_all('SELECT product_name, qty, mrp, sale_price, options_text, custom_size, note FROM order_items WHERE order_id = ? ORDER BY id', [$id]) as $r) {
    $items[] = ['name' => $r['product_name'], 'qty' => (int)$r['qty'], 'options' => $r['options_text'], 'note' => $r['note'],
                'unitMrp' => fw_num($r['mrp']), 'unitSale' => fw_num($r['sale_price']), 'line' => fw_num((float)$r['sale_price'] * (int)$r['qty'])];
  }
  return [
    'id' => (int)$o['id'], 'orderId' => $o['order_code'], 'payMethod' => (string)($o['payment_method'] ?? 'cod'), 'payToken' => (string)($o['pay_token'] ?? ''),
    'subtotal' => fw_num($o['subtotal']), 'discount' => fw_num($o['discount']), 'shipping' => fw_num($o['shipping']),
    'total' => fw_num($o['total']), 'tax' => fw_num($o['tax']),
    'customer' => ['name' => (string)$o['customer_name'], 'phone' => (string)$o['customer_phone'], 'email' => (string)$o['customer_email'], 'address1' => (string)$o['customer_address1'],
                   'address2' => (string)$o['customer_address2'], 'landmark' => (string)$o['customer_landmark'], 'area' => (string)$o['customer_area'],
                   'pincode' => (string)$o['customer_pincode'], 'city' => (string)$o['customer_city'], 'state' => (string)$o['customer_state']],
    'items' => $items,
  ];
}

/* ------------------------------------------------------------------ e-mails */
/**
 * Sales mailbox (+ info@) gets the order; the customer gets a confirmation. Built only from saved data, never from the browser.
 * Returns true when the sales copy went out. Never throws: the order is already saved.
 */
function fw_order_send_mails(array $o): bool {
  $ok = false;
  try {
    require_once __DIR__ . '/mail.php';
    $cfg = fw_load_config();
    $c = $o['customer'];
    $online = ($o['payMethod'] ?? 'cod') === 'upi' && ($o['payToken'] ?? '') !== '';
    if ($online) require_once __DIR__ . '/pay.php';
    $payUrl = $online ? rtrim((string)$cfg['site_url'], '/') . '/pay.html?t=' . $o['payToken'] : '';
    $addr = implode(', ', array_filter([$c['address1'], $c['address2'], $c['landmark'], $c['area'], $c['city'], $c['state'], $c['pincode']], function ($x) { return $x !== ''; }));

    $rows = [['Order ID', $o['orderId']], ['Payment', $online ? 'Online payment (UPI / QR) — awaiting payment' : 'Cash on Delivery (pay on delivery)'], ['Customer', $c['name']], ['Phone', $c['phone']], ['Email', $c['email']], ['Delivery address', $addr]];
    foreach ($o['items'] as $i => $it) {
      $v = $it['name'] . ' × ' . $it['qty'] . ' — ' . fw_money($it['line']);
      if ($it['options'] !== '') $v .= "\nOptions: " . $it['options'];
      if ($it['note'] !== '')    $v .= "\nNote: " . $it['note'];
      $rows[] = ['Item ' . ($i + 1), $v];
    }
    $rows[] = ['Shipping', $o['shipping'] > 0 ? fw_money($o['shipping']) : 'Free'];
    $rows[] = [$online ? 'Amount to be paid' : 'Total to collect', fw_money($o['total'])];

    $text = ''; 
    $h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    $table = '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">';
    foreach ($rows as [$l, $v]) {
      $text .= $l . ': ' . $v . "\n";
      $table .= '<tr><td style="padding:7px 12px 7px 0;color:#5b6785;vertical-align:top;white-space:nowrap;border-bottom:1px solid #eef1f8">' . $h($l) . '</td>'
              . '<td style="padding:7px 0;border-bottom:1px solid #eef1f8">' . nl2br($h($v)) . '</td></tr>';
    }
    $table .= '</table>';
    $wrap = function (string $title, string $inner) use ($h): string {
      return '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:640px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden">'
           . '<div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world &nbsp;<span style="font-size:12px;opacity:.7">The Craft of Luxurious Living</span></div>'
           . '<div style="padding:20px 22px"><h2 style="margin:0 0 14px;font-size:17px">' . $h($title) . '</h2>' . $inner . '</div></div>';
    };

    $info = (string)$cfg['boxes']['info']; $sales = (string)$cfg['boxes'][$cfg['routes']['checkout'] ?? 'sales'];
    $cc = $sales !== $info ? [$info] : [];
    $subject = '[' . $cfg['site_name'] . '] ' . ($online ? 'New ONLINE-PAYMENT order (awaiting payment) ' : 'New COD order ') . $o['orderId'] . ' — ' . $c['name'] . ' — ' . fw_money($o['total']);
    $ok = fwm_send_logged($cfg, 'order_team', (int)$o['id'], $sales, $cc, $subject, $text . "\n-- \nPlaced on the website · IP stored with the order\n", $wrap(($online ? 'New online-payment order ' : 'New COD order ') . $o['orderId'], $table), [], $c['email'], $c['name']);

    /* customer confirmation: only ever to the address they typed for THIS order, best effort */
    try {
      $intro = 'Thank you for your order with Furniworld. Your order has been placed successfully. Our team will contact you shortly to confirm the order and discuss the further process (size, finish and delivery date). Payment will be collected in cash on delivery. Please keep your order ID handy: ' . $o['orderId'] . '.';
      if ($online) $intro = 'Thank you for your order with Furniworld. Your order has been placed. To complete it, please pay ' . fw_money($o['total']) . ' by scanning the QR code on your private payment page: ' . $payUrl . ' . After paying, send us the transaction ID and a screenshot on the same page. Orders that are not paid within ' . FW_PAY_HOLD_HOURS . ' hours are cancelled automatically. Once we verify your payment, our team will contact you to confirm the order and the delivery date.';
      $ctext = 'Dear ' . $c['name'] . ",\n\n" . $intro . "\n\n" . $text . "\nFor any help, call/WhatsApp +91 91046 24488 / +91 87807 07606 or write to " . $info . ".\n\nThank you for choosing Furniworld.\n";
      $chtml = '<p style="font-family:Arial,sans-serif;color:#0b1b4d">Dear ' . $h($c['name']) . ',</p><p style="font-family:Arial,sans-serif;color:#0b1b4d">' . $h($intro) . '</p>'
             . ($online ? '<p style="font-family:Arial,sans-serif;margin:16px 0"><a href="' . $h($payUrl) . '" style="background:#0b1b4d;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">Pay ' . $h(fw_money($o['total'])) . ' now (QR code)</a></p>' : '')
             . $wrap('Your order ' . $o['orderId'] . ' has been placed', $table)
             . '<p style="font-family:Arial,sans-serif;color:#0b1b4d;font-size:13px">Questions? Call / WhatsApp <b>+91 91046 24488</b> / <b>+91 87807 07606</b> or write to ' . $h($info) . '.</p>';
      fwm_send_logged($cfg, 'order_customer', (int)$o['id'], $c['email'], [], '[' . $cfg['site_name'] . '] Your order ' . $o['orderId'] . ' has been placed', $ctext, $chtml, [], $info, (string)$cfg['site_name']);
    } catch (Throwable $e) { error_log('[furniworld order mail] customer copy failed: ' . $e->getMessage()); }
  } catch (Throwable $e) {
    error_log('[furniworld order mail] ' . $o['orderId'] . ': ' . $e->getMessage());
  }
  if (!$ok) audit(null, 'order_mail_failed', 'orders', (int)$o['id'], ['code' => $o['orderId']]);
  return $ok;
}

/* ==================================================================== admin: change an order's status / payment status */
const FW_ORDER_STATUS   = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const FW_PAYMENT_STATUS = ['Pending', 'Paid', 'Cancelled'];

/** The e-mail the BUYER gets when the admin changes the order status: [subject, headline, message, accent colour]. Edit the wording here. */
function fw_order_status_messages(): array {
  return [
    'Confirmed'  => ['Your order has been confirmed', 'Your order has been confirmed',
                     'Good news! We have confirmed your order. Our team will stay in touch with you about the next steps and the delivery date. Payment will be collected in cash on delivery.', '#1f8f4e'],
    'Processing' => ['Your order is being prepared', 'Your order is being prepared',
                     'Our team has started preparing your order. Quality checks and finishing are in progress. We will let you know as soon as it is ready to ship.', '#d98a00'],
    'Shipped'    => ['Your order has been shipped', 'Your order has been shipped',
                     'Your order has left our workshop and is on its way to you. Please keep your phone nearby, our delivery team will call before arriving. If you chose Cash on Delivery, please keep the amount ready.', '#2563eb'],
    'Delivered'  => ['Your order has been delivered', 'Your order has been delivered',
                     'Your order has been delivered. We hope you love your new furniture! If anything is not perfect, please call or write to us and we will make it right.', '#1f8f4e'],
    'Cancelled'  => ['Your order has been cancelled', 'Your order has been cancelled',
                     'Your order has been cancelled. If you did not ask for this, or would like to place the order again, please contact us and we will be happy to help.', '#c0392b'],
  ];
}

/** mails waiting for the database commit, so the buyer is never told something that was then rolled back */
function fw_order_mail_queue(?array $add = null, bool $flush = false): array {
  static $q = [];
  if ($add !== null) $q[] = $add;
  if ($flush) { $out = $q; $q = []; return $out; }
  return $q;
}

/** Admin changes an order. Partial update: only orderStatus and/or paymentStatus are accepted; the order itself never changes. */
function fw_save_order(?int $id, array $d): int {
  if ($id === null) throw new FwInvalid('Orders are placed by customers at checkout and cannot be created here');
  $o = fw_must_exist('orders', $id, 'This order');
  $cols = [];
  $status  = fw_enum_in($d, 'orderStatus', 'Order status', FW_ORDER_STATUS);
  $payment = fw_enum_in($d, 'paymentStatus', 'Payment status', FW_PAYMENT_STATUS);
  if ($status !== null)  $cols['order_status'] = $status;
  if ($payment !== null) $cols['payment_status'] = $payment;
  if (!$cols) throw new FwInvalid('Nothing to change');
  if ($status !== null && $status !== (string)$o['order_status']) {
    $was = (string)$o['order_status'];
    if ($status === 'Cancelled' && $was === 'Delivered') throw new FwInvalid('A delivered order cannot be cancelled', 'orderStatus');
    $items = db_all('SELECT product_id, qty FROM order_items WHERE order_id = ? AND product_id IS NOT NULL ORDER BY product_id', [$id]);
    if ($status === 'Cancelled') {                       // cancelled: the stock goes back on the shelf
      foreach ($items as $it) db_exec('UPDATE products SET quantity = quantity + ? WHERE id = ?', [(int)$it['qty'], (int)$it['product_id']]);
    } elseif ($was === 'Cancelled') {                    // a cancelled order is re-opened: take the stock out again (if it is still there)
      foreach ($items as $it) {
        if (db_exec('UPDATE products SET quantity = quantity - ? WHERE id = ? AND quantity >= ?', [(int)$it['qty'], (int)$it['product_id'], (int)$it['qty']]) !== 1)
          throw new FwInvalid('This order cannot be re-opened: an item is no longer in stock. Increase the stock first', 'orderStatus');
      }
    }
  }
  fw_update('orders', $id, $cols);
  if ($status !== null && $status !== (string)$o['order_status']) fw_order_mail_queue(['id' => $id, 'status' => $status]);   // only a real change sends a mail
  return $id;
}

/** send the queued buyer mails. Call AFTER the transaction is committed. Never throws. */
function fw_order_flush_mails(): void {
  foreach (fw_order_mail_queue(null, true) as $job) {
    $ok = false;
    try { $ok = fw_order_status_mail((int)$job['id'], (string)$job['status']); }
    catch (Throwable $e) { error_log('[furniworld order status mail] ' . $e->getMessage()); }
    if (!$ok) { try { audit(null, 'order_status_mail_failed', 'orders', (int)$job['id'], ['status' => $job['status']]); } catch (Throwable $e) { } }
  }
}

/** one status mail to the buyer. true = sent (or nothing to send, e.g. back to Pending) */
function fw_order_status_mail(int $orderId, string $status, string $note = ''): bool {
  $m = fw_order_status_messages()[$status] ?? null;
  if ($m === null) return true;
  require_once __DIR__ . '/mail.php';
  [$subject, $headline, $para, $color] = $m;
  if ($note !== '') $para .= ' ' . $note;
  $o = fw_order_load($orderId); $c = $o['customer'];
  if (!fwm_valid_email($c['email'])) return false;
  $cfg = fw_load_config();
  $info = (string)$cfg['boxes']['info'];
  $h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };

  $rows = [['Order ID', $o['orderId']], ['Payment', 'Cash on Delivery']];
  foreach ($o['items'] as $i => $it) {
    $v = $it['name'] . ' × ' . $it['qty'] . ' — ' . fw_money($it['line']);
    if ($it['options'] !== '') $v .= "\nOptions: " . $it['options'];
    $rows[] = ['Item ' . ($i + 1), $v];
  }
  $rows[] = ['Total', fw_money($o['total'])];
  $addr = implode(', ', array_filter([$c['address1'], $c['address2'], $c['landmark'], $c['area'], $c['city'], $c['state'], $c['pincode']], function ($x) { return $x !== ''; }));
  $rows[] = ['Delivery address', $addr];

  $text = ''; $table = '<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">';
  foreach ($rows as [$l, $v]) {
    $text .= $l . ': ' . $v . "\n";
    $table .= '<tr><td style="padding:7px 12px 7px 0;color:#5b6785;vertical-align:top;white-space:nowrap;border-bottom:1px solid #eef1f8">' . $h($l) . '</td>'
            . '<td style="padding:7px 0;border-bottom:1px solid #eef1f8">' . nl2br($h($v)) . '</td></tr>';
  }
  $table .= '</table>';
  $html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:640px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden">'
        . '<div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world &nbsp;<span style="font-size:12px;opacity:.7">The Craft of Luxurious Living</span></div>'
        . '<div style="height:4px;background:' . $color . '"></div>'
        . '<div style="padding:20px 22px"><h2 style="margin:0 0 14px;font-size:18px;color:' . $color . '">' . $h($headline) . '</h2>'
        . '<p style="font-size:14px;line-height:1.6;margin:0 0 10px">Dear ' . $h($c['name']) . ',</p>'
        . '<p style="font-size:14px;line-height:1.6;margin:0 0 16px">' . $h($para) . '</p>' . $table
        . '<p style="font-size:13px;margin:18px 0 0">Questions? Call / WhatsApp <b>+91 91046 24488</b> / <b>+91 87807 07606</b> or write to ' . $h($info) . '.</p>'
        . '<p style="font-size:13px;margin:10px 0 0">Thank you for choosing Furniworld.</p></div></div>';
  $plain = 'Dear ' . $c['name'] . ",\n\n" . $headline . ' (Order ' . $o['orderId'] . ")\n\n" . $para . "\n\n" . $text
         . "\nFor any help, call/WhatsApp +91 91046 24488 / +91 87807 07606 or write to " . $info . ".\n\nThank you for choosing Furniworld.\n";
  return fwm_send_logged($cfg, 'order_status', $orderId, $c['email'], [], '[' . $cfg['site_name'] . '] ' . $subject . ' — Order ' . $o['orderId'], $plain, $html, [], $info, (string)$cfg['site_name']);
}

/* ------------------------------------------------------------------ admin: read-only lists */
/** every order in the shape js/admin.js expects (orders screen, dashboard, customers' order counts) */
function fw_orders(): array {
  if (is_file(__DIR__ . '/pay.php')) { require_once __DIR__ . '/pay.php'; fw_pay_expire_stale(); }   // unpaid online orders expire here too (no cron needed)
  $rows = db_all('SELECT o.*, UNIX_TIMESTAMP(o.created_at) AS ts FROM orders o ORDER BY o.id DESC');
  if (!$rows) return [];
  $items = fw_group(db_all('SELECT order_id, product_id, product_name, product_image, qty, mrp, sale_price, options_text, note FROM order_items ORDER BY order_id, id'), 'order_id');
  $out = [];
  foreach ($rows as $o) {
    $products = [];
    foreach ($items[(int)$o['id']] ?? [] as $it) {
      $products[] = ['id' => $it['product_id'] === null ? '' : (string)$it['product_id'], 'name' => $it['product_name'], 'image' => (string)$it['product_image'],
                     'qty' => (int)$it['qty'], 'price' => fw_num($it['mrp']), 'salePrice' => fw_num($it['sale_price']),
                     'options' => (string)$it['options_text'], 'note' => (string)$it['note']];
    }
    $out[] = [
      'id' => (string)$o['id'], 'orderId' => $o['order_code'],
      'customer' => ['id' => $o['customer_id'] === null ? '' : (string)$o['customer_id'], 'name' => (string)$o['customer_name'], 'phone' => (string)$o['customer_phone'],
                     'email' => (string)$o['customer_email'], 'address1' => (string)$o['customer_address1'], 'address2' => (string)$o['customer_address2'],
                     'landmark' => (string)$o['customer_landmark'], 'area' => (string)$o['customer_area'], 'pincode' => (string)$o['customer_pincode'],
                     'city' => (string)$o['customer_city'], 'state' => (string)$o['customer_state']],
      'products' => $products,
      'subtotal' => fw_num($o['subtotal']), 'discount' => fw_num($o['discount']), 'shipping' => fw_num($o['shipping']), 'total' => fw_num($o['total']),
      'paymentMethod' => $o['payment_method'] === 'cod' ? 'Cash on Delivery' : ($o['payment_method'] === 'upi' ? 'Online payment (UPI / QR)' : (string)$o['payment_method']),   // the table stores short codes
      'payTxn' => (string)($o['pay_txn'] ?? ''), 'hasProof' => trim((string)($o['pay_proof'] ?? '')) !== '', 'payProofAt' => !empty($o['pay_proof_at']) ? fw_iso((int)strtotime((string)$o['pay_proof_at'])) : '',
      'payExpiresAt' => !empty($o['pay_expires']) ? fw_iso((int)strtotime((string)$o['pay_expires'])) : '',
      'paymentStatus' => $o['payment_status'], 'orderStatus' => $o['order_status'],
      'createdAt' => fw_iso($o['ts']),
    ];
  }
  return $out;
}

function fw_customers(): array {
  $out = [];
  foreach (db_all('SELECT *, UNIX_TIMESTAMP(created_at) AS ts FROM customers ORDER BY id DESC') as $c) {
    $out[] = ['id' => (string)$c['id'], 'name' => (string)$c['name'], 'phone' => (string)$c['phone'], 'email' => (string)$c['email'], 'address1' => (string)$c['address1'], 'address2' => (string)$c['address2'],
              'landmark' => (string)$c['landmark'], 'area' => (string)$c['area'], 'pincode' => (string)$c['pincode'], 'city' => (string)$c['city'], 'state' => (string)$c['state'], 'createdAt' => fw_iso($c['ts'])];
  }
  return $out;
}