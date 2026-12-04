<?php
/* ==========================================================================
   Furniworld — PUBLIC online-payment endpoint (Step 7).
   GET   pay.php?cfg=1                      {ok, online:true|false}            is online payment available at checkout?
   GET   pay.php?t=<token>                  {ok, order:{...}}                  what the private payment page shows
   POST  multipart  action=proof, t, txn, proof(file)                          customer sends the transaction ID + screenshot
   POST  multipart  action=cancel, t                                           customer cancels (only before sending proof)
   The token is a long random secret in the link e-mailed to the customer. Nothing here can mark an order as paid: only the admin can.
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/lib/pay.php';

header('X-Content-Type-Options: nosniff');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET', 'POST'], true)) { header('Allow: GET, POST'); json_out(['ok' => false, 'error' => 'Not allowed'], 405); }

if ($method === 'POST') {          // only our own pages may post here
  $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
  if ($origin !== '') {
    $oh = (string)parse_url($origin, PHP_URL_HOST);
    $hh = (string)preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? ''));
    if ($oh === '' || strcasecmp($oh, $hh) !== 0) json_out(['ok' => false, 'error' => 'Not allowed'], 403);
  }
}
header('Cache-Control: no-store');

try {
  if ($method === 'GET' && isset($_GET['cfg'])) { $st = fw_pay_status(); json_out(['ok' => true, 'online' => $st === 'ok'] + (fw_is_local() ? ['reason' => $st] : [])); }

  $token = (string)($_GET['t'] ?? $_POST['t'] ?? '');

  if ($method === 'GET') {
    fw_pay_expire_stale();
    $o = fw_pay_order($token);
    if (!$o) json_out(['ok' => false, 'error' => 'This payment link is not valid. Please use the link from your order e-mail, or call us on +91 91046 24488'], 404);
    json_out(['ok' => true, 'order' => fw_pay_view($o)]);
  }

  $action = (string)($_POST['action'] ?? '');
  if ($action === 'proof') {
    $o = fw_pay_submit_proof($token, (string)($_POST['txn'] ?? ''), client_ip());
    json_out(['ok' => true, 'order' => fw_pay_view(fw_pay_order($token) ?? $o)]);
  }
  if ($action === 'cancel') {
    fw_pay_cancel($token);
    json_out(['ok' => true, 'order' => fw_pay_view(fw_pay_order($token))]);
  }
  json_out(['ok' => false, 'error' => 'Unknown action'], 400);
} catch (FwNotFound $e) {
  json_out(['ok' => false, 'error' => $e->getMessage()], 404);
} catch (FwOrderProblem $e) {
  json_out(['ok' => false, 'code' => $e->codeName, 'error' => $e->getMessage()], $e->http);
} catch (FwInvalid $e) {
  json_out(['ok' => false, 'code' => 'invalid', 'field' => $e->field, 'error' => $e->getMessage()], 422);
} catch (Throwable $e) {
  error_log('[furniworld pay] ' . fw_debug_line($e));
  json_out(['ok' => false, 'error' => 'Something went wrong. Please try again, or call us on +91 91046 24488'] + (fw_is_local() ? ['detail' => fw_debug_line($e)] : []), 500);
}