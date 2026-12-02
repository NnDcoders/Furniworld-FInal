<?php
/* ==========================================================================
   Furniworld — PUBLIC form endpoint (Step 6): contact / vendor / careers / feedback / newsletter.
   POST  multipart/form-data   form = inquiry | vendor | careers | feedback | newsletter, the form's fields, hp (honeypot),
                               page, and for vendor/careers the file fields (portfolio / resume)
   200   {ok:true, already?:true}
   422   {ok:false, code:'invalid', field, error}        a field is wrong
   429   {ok:false, code:'rate', error}                  too many submissions from this address
   Everything is SAVED first, the answer goes back to the visitor, and only then is the e-mail sent: a slow or broken
   mail server can never lose a message or make the visitor wait.
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/auth.php';          // json_out(), client_ip(), audit()  (no session: visitors have none)
require_once __DIR__ . '/lib/forms.php';

ignore_user_abort(true);
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Allow: POST'); json_out(['ok' => false, 'error' => 'POST only'], 405); }

/* only our own pages may post here (no CORS headers are ever sent) */
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '') {
  $oh = (string)parse_url($origin, PHP_URL_HOST);
  $hh = (string)preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? ''));
  if ($oh === '' || strcasecmp($oh, $hh) !== 0) json_out(['ok' => false, 'error' => 'Not allowed'], 403);
}
/* a file bigger than the server's post_max_size arrives as an EMPTY request */
if (!$_POST && !$_FILES && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0)
  json_out(['ok' => false, 'code' => 'invalid', 'error' => 'The file is too large for this server. Please send a smaller file (5 MB maximum)'], 413);

$kind = (string)($_POST['form'] ?? '');
if (!isset(FW_FORM_DEFAULT_ROUTE[$kind])) json_out(['ok' => false, 'code' => 'invalid', 'error' => 'Unknown form'], 400);

/* honeypot: real visitors never fill it; bots do. Pretend it worked, save nothing. */
if (!empty($_POST['hp']) || !empty($_POST['_hp'])) json_out(['ok' => true]);

try {
  $res = fw_form_submit($kind, $_POST, client_ip());
} catch (FwFormProblem $e) {
  json_out(['ok' => false, 'code' => $e->codeName, 'error' => $e->getMessage()], $e->http);
} catch (FwInvalid $e) {
  json_out(['ok' => false, 'code' => 'invalid', 'field' => $e->field, 'error' => $e->getMessage()], 422);
} catch (Throwable $e) {
  error_log('[furniworld form] ' . $kind . ' ' . fw_debug_line($e));
  json_out(['ok' => false, 'code' => 'server', 'error' => 'We could not save your message right now. Please try again, or call us on +91 91046 24488'] + (fw_is_local() ? ['detail' => fw_debug_line($e)] : []), 500);
}

/* ---- answer the visitor NOW ... */
$json = (string)json_encode(['ok' => true, 'already' => $res['already']], JSON_UNESCAPED_UNICODE);
http_response_code(200);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Connection: close');
header('Content-Length: ' . strlen($json));
echo $json;
while (ob_get_level() > 0) { @ob_end_flush(); }
flush();
if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();

/* ... and e-mail it afterwards */
@set_time_limit(60);
fw_form_send_mail($res['job']);
