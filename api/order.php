<?php
/* ==========================================================================
   Furniworld — PUBLIC checkout endpoint (Step 5).
   POST  application/json   {requestId, customer{name,phone,email,address1,address2,landmark,area,pincode,city,state},
                              items[{id,qty,sel{},size{l,w,h}|null,note}], expectTotal, hp}
   200   {ok:true, orderId, total, subtotal, discount, shipping, items[], customer{name,email,phone}, mail:'sending'}
   409   {ok:false, code:'changed'|'stock', error}      prices / stock / options changed: the browser refreshes the cart
   422   {ok:false, code:'invalid', field, error}        a form field is wrong
   429   {ok:false, code:'rate', error}                  too many orders
   The browser is never trusted for money: see api/lib/orders.php. Confirmation e-mails are sent AFTER this answer
   has gone back to the visitor, so a slow mail server can never make checkout feel stuck.
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/auth.php';          // json_out(), client_ip(), audit()  (no session is started: visitors have none)
require_once __DIR__ . '/lib/orders.php';

ignore_user_abort(true);                      // if the visitor closes the tab right after paying nothing is lost
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Allow: POST'); json_out(['ok' => false, 'error' => 'POST only'], 405); }

/* only our own pages may post here (no CORS headers are ever sent, and a JSON body cannot be sent by a plain cross-site form) */
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '') {
  $oh = (string)parse_url($origin, PHP_URL_HOST);
  $hh = (string)preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? ''));
  if ($oh === '' || strcasecmp($oh, $hh) !== 0) json_out(['ok' => false, 'error' => 'Not allowed'], 403);
}
if (stripos((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') === false) json_out(['ok' => false, 'error' => 'Unsupported request'], 415);

$raw = (string)file_get_contents('php://input', false, null, 0, 65537);
if (strlen($raw) > 65536) json_out(['ok' => false, 'error' => 'Request too large'], 413);
$body = json_decode($raw, true);
if (!is_array($body)) json_out(['ok' => false, 'code' => 'invalid', 'error' => 'The request could not be read'], 400);

/* honeypot: real visitors never fill this; bots do. Pretend it worked, save nothing. */
if (!empty($body['hp'])) json_out(['ok' => true, 'orderId' => 'FW' . date('ymd') . str_pad((string)random_int(0, 9999), 4, '0', STR_PAD_LEFT), 'total' => 0, 'items' => [], 'customer' => [], 'mail' => 'sending']);

try {
  $order = fw_place_order($body, client_ip());
} catch (FwOrderProblem $e) {
  json_out(array_merge(['ok' => false, 'code' => $e->codeName, 'error' => $e->getMessage()], $e->extra), $e->http);
} catch (FwInvalid $e) {
  if ($e->field === 'items') json_out(['ok' => false, 'code' => 'changed', 'error' => $e->getMessage()], 409);   // options changed since it was added
  json_out(['ok' => false, 'code' => 'invalid', 'field' => $e->field, 'error' => $e->getMessage()], 422);
} catch (PDOException $e) {
  $n = (int)($e->errorInfo[1] ?? 0);
  error_log('[furniworld order] DB ' . $n . ': ' . $e->getMessage());
  if ($n === 1213 || $n === 1205) json_out(['ok' => false, 'code' => 'busy', 'error' => 'The shop is busy right now. Please press "Place order" again'], 503);
  json_out(['ok' => false, 'code' => 'server', 'error' => 'We could not save your order. Please try again, or call us on +91 91046 24488'] + (fw_is_local() ? ['detail' => fw_debug_line($e)] : []), 500);
} catch (Throwable $e) {
  error_log('[furniworld order] ' . fw_debug_line($e));
  json_out(['ok' => false, 'code' => 'server', 'error' => 'We could not save your order. Please try again, or call us on +91 91046 24488'] + (fw_is_local() ? ['detail' => fw_debug_line($e)] : []), 500);
}

/* ---- answer the visitor NOW ... */
$out = [
  'ok' => true, 'orderId' => $order['orderId'], 'total' => $order['total'], 'subtotal' => $order['subtotal'],
  'discount' => $order['discount'], 'shipping' => $order['shipping'],
  'items' => array_map(function ($i) { return ['name' => $i['name'], 'qty' => $i['qty'], 'options' => $i['options']]; }, $order['items']),
  'customer' => ['name' => $order['customer']['name'], 'email' => $order['customer']['email'], 'phone' => $order['customer']['phone']],
  'payMethod' => $order['payMethod'], 'payToken' => $order['payMethod'] === 'upi' ? $order['payToken'] : '',
  'mail' => $order['duplicate'] ? 'already' : 'sending',
];
$json = (string)json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
http_response_code(200);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Connection: close');
header('Content-Length: ' . strlen($json));
echo $json;
while (ob_get_level() > 0) { @ob_end_flush(); }
flush();
if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();

/* ... and send the e-mails afterwards (never twice for a repeated request) */
if (!$order['duplicate']) {
  @set_time_limit(60);
  fw_order_send_mails($order);
}