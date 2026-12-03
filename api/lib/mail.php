<?php
/* ==========================================================================
   Furniworld — mail transport (SMTP or PHP mail()) for code that sends e-mail ITSELF (order confirmations).
   This is the same transport api/send-mail.php uses, with fwm_ names so both can live side by side.
   (Step 6 moves send-mail.php onto this file so there is only one copy.)
   Usage:  $cfg = require __DIR__.'/../config.php';
           fwm_deliver($cfg, $to, $ccList, $subject, $text, $html, [], $replyTo, $replyName);   // throws on failure
   ========================================================================== */
declare(strict_types=1);
if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

/* works with or without the mbstring extension (some hosts do not enable it) */
function fwm_sub(string $s, int $start, int $len): string {
  if (function_exists('mb_substr')) return mb_substr($s, $start, $len);
  return preg_match('/^.{0,' . $len . '}/us', $s, $m) ? $m[0] : substr($s, 0, $len);
}
function fwm_clean_line(string $s, int $max = 200): string {           // strip anything that could inject headers
  $s = preg_replace('/[\r\n\t]+/', ' ', $s) ?? '';
  return trim(fwm_sub($s, 0, $max));
}
function fwm_valid_email(string $e): bool { return (bool)filter_var($e, FILTER_VALIDATE_EMAIL) && strlen($e) <= 120; }
function fwm_enc_header(string $s): string { return preg_match('/[^\x20-\x7e]/', $s) ? '=?UTF-8?B?' . base64_encode($s) . '?=' : $s; }
function fwm_addr(string $email, string $name = ''): string {
  return $name !== '' ? fwm_enc_header($name) . ' <' . $email . '>' : $email;
}


/* ---------- MIME builder ---------- */
function fwm_build_mime(array $hdr, string $text, string $html, array $atts): array {
  $b1 = '=_m_' . bin2hex(random_bytes(8)); $b2 = '=_a_' . bin2hex(random_bytes(8));
  $h = $hdr + [];
  $h['MIME-Version'] = '1.0';
  $h['Date'] = date('r');
  $h['Message-ID'] = '<' . bin2hex(random_bytes(10)) . '@' . (preg_replace('/^.*@/', '', $hdr['_from_email']) ?: 'localhost') . '>';
  unset($h['_from_email']);
  $alt = "--$b2\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
       . "--$b2\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html))
       . "--$b2--\r\n";
  if ($atts) {
    $h['Content-Type'] = "multipart/mixed; boundary=\"$b1\"";
    $body = "--$b1\r\nContent-Type: multipart/alternative; boundary=\"$b2\"\r\n\r\n$alt";
    foreach ($atts as $a) {
      $body .= "--$b1\r\nContent-Type: application/octet-stream; name=\"" . $a['name'] . "\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"" . $a['name'] . "\"\r\n\r\n" . chunk_split(base64_encode($a['data']));
    }
    $body .= "--$b1--\r\n";
  } else {
    $h['Content-Type'] = "multipart/alternative; boundary=\"$b2\"";
    $body = $alt;
  }
  return [$h, $body];
}

/* ---------- transports ---------- */
function fwm_smtp_send(array $smtp, string $from, array $rcpts, array $headers, string $body): void {
  $secure = strtolower((string)$smtp['secure']);
  $host = (string)$smtp['host']; $port = (int)$smtp['port'];
  $fp = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $en, $es, 15);
  if (!$fp) throw new RuntimeException("SMTP connect failed: $es");
  stream_set_timeout($fp, 20);
  $read = function () use ($fp): string {
    $r = '';
    while (($l = fgets($fp, 515)) !== false) { $r .= $l; if (strlen($l) < 4 || $l[3] === ' ') break; }
    return $r;
  };
  $cmd = function (string $c, array $ok) use ($fp, $read): string {
    if ($c !== '') fwrite($fp, $c . "\r\n");
    $r = $read();
    if (!in_array((int)substr($r, 0, 3), $ok, true)) throw new RuntimeException('SMTP error: ' . trim($r));
    return $r;
  };
  $cmd('', [220]);
  $ehlo = 'EHLO ' . (preg_replace('/[^A-Za-z0-9.-]/', '', $_SERVER['SERVER_NAME'] ?? 'localhost') ?: 'localhost');
  $cmd($ehlo, [250]);
  if ($secure === 'tls') {
    $cmd('STARTTLS', [220]);
    if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('TLS failed');
    $cmd($ehlo, [250]);
  }
  if ($smtp['user'] !== '') {
    $cmd('AUTH LOGIN', [334]);
    $cmd(base64_encode((string)$smtp['user']), [334]);
    $cmd(base64_encode((string)$smtp['pass']), [235]);
  }
  $cmd('MAIL FROM:<' . $from . '>', [250]);
  foreach ($rcpts as $r) $cmd('RCPT TO:<' . $r . '>', [250, 251]);
  $cmd('DATA', [354]);
  $msg = '';
  foreach ($headers as $k => $v) $msg .= $k . ': ' . $v . "\r\n";
  $msg .= "\r\n" . $body;
  $msg = preg_replace('/(?<!\r)\n/', "\r\n", $msg) ?? $msg;
  $msg = preg_replace('/^\./m', '..', $msg) ?? $msg;               // dot-stuffing
  fwrite($fp, $msg . "\r\n.\r\n");
  $cmd('', [250]);
  $cmd('QUIT', [221]);
  fclose($fp);
}

/** true when the three PHPMailer files have been copied into api/lib/phpmailer/src/ (see api/lib/phpmailer/README.txt) */
function fwm_phpmailer_available(): bool {
  $d = __DIR__ . '/phpmailer/src/';
  return is_file($d . 'PHPMailer.php') && is_file($d . 'SMTP.php') && is_file($d . 'Exception.php');
}

/** sends through SMTP using the PHPMailer library; throws RuntimeException with the server's own error text */
function fwm_deliver_phpmailer(array $cfg, string $to, array $cc, string $subject, string $text, string $html, array $atts, string $replyTo, string $replyName): void {
  require_once __DIR__ . '/phpmailer/src/Exception.php';
  require_once __DIR__ . '/phpmailer/src/PHPMailer.php';
  require_once __DIR__ . '/phpmailer/src/SMTP.php';
  $s = $cfg['smtp'];
  $m = new \PHPMailer\PHPMailer\PHPMailer(true);                      // true = errors are thrown, not hidden
  try {
    $m->CharSet = 'UTF-8';
    $m->isSMTP();
    $m->Host = (string)$s['host'];
    $m->Port = (int)($s['port'] ?? 587);
    $secure = strtolower((string)($s['secure'] ?? 'tls'));                 // 'ssl' = port 465, 'tls' = port 587 (STARTTLS), '' = none
    $m->SMTPSecure = $secure === 'ssl' ? 'ssl' : ($secure === 'tls' ? 'tls' : '');
    $m->SMTPAutoTLS = $secure !== '';
    $m->SMTPAuth = (string)($s['user'] ?? '') !== '';
    if ($m->SMTPAuth) { $m->Username = (string)$s['user']; $m->Password = (string)($s['pass'] ?? ''); }
    $m->Timeout = 20;
    $from = (string)$cfg['from_email'];
    $m->Hostname = (string)substr((string)strrchr($from, '@'), 1);           // e-mail ids and the HELO name use your own domain
    if (!empty($GLOBALS['FWM_DEBUG'])) {                                   // only the test script sets this
      $m->SMTPDebug = 2;
      /* show the whole conversation with the mail server, but NEVER the login: user name and password travel base64-encoded and would be printed */
      $m->Debugoutput = function ($str, $level) {
        $str = (string)preg_replace('/^(\s*CLIENT -> SERVER: )[A-Za-z0-9+\/]{8,}={0,2}\s*$/m', '$1[hidden]', (string)$str);
        $str = (string)preg_replace('/(CLIENT -> SERVER: AUTH (?:PLAIN|LOGIN|CRAM-MD5) )[A-Za-z0-9+\/=]+/', '$1[hidden]', $str);
        echo rtrim($str), "\n";
      };
    }
    $m->setFrom($from, (string)$cfg['from_name']);
    $m->addAddress($to);
    foreach ($cc as $c) $m->addCC($c);
    if ($replyTo !== '' && fwm_valid_email($replyTo)) $m->addReplyTo($replyTo, $replyName);
    $m->Subject = $subject;
    $m->isHTML(true);
    $m->Body = $html;
    $m->AltBody = $text;
    foreach ($atts as $a) $m->addStringAttachment((string)$a['data'], (string)$a['name']);
    $m->send();
  } catch (\PHPMailer\PHPMailer\Exception $e) {
    throw new RuntimeException('SMTP: ' . $m->ErrorInfo, 0, $e);
  }
}

/** Sends one e-mail: PHPMailer + SMTP when available, else the built-in SMTP sender, else PHP mail(). Throws on failure. */
function fwm_deliver(array $cfg, string $to, array $cc, string $subject, string $text, string $html, array $atts, string $replyTo, string $replyName): void {
  if (!empty($cfg['smtp']['host']) && fwm_phpmailer_available()) { fwm_deliver_phpmailer($cfg, $to, $cc, $subject, $text, $html, $atts, $replyTo, $replyName); return; }
  $fromEmail = $cfg['from_email'];
  $hdr = [
    '_from_email' => $fromEmail,
    'From' => fwm_addr($fromEmail, $cfg['from_name']),
    'To' => $to,
    'Subject' => fwm_enc_header($subject),
  ];
  if ($cc) $hdr['Cc'] = implode(', ', $cc);
  if ($replyTo !== '' && fwm_valid_email($replyTo)) $hdr['Reply-To'] = fwm_addr($replyTo, $replyName);
  [$h, $body] = fwm_build_mime($hdr, $text, $html, $atts);
  $smtp = $cfg['smtp'];
  if (!empty($smtp['host'])) {
    fwm_smtp_send($smtp, $fromEmail, array_merge([$to], $cc), $h, $body);
    return;
  }
  /* PHP mail(): To and Subject are passed separately, the rest are additional headers */
  $mh = $h; unset($mh['To'], $mh['Subject']);
  $hs = ''; foreach ($mh as $k => $v) $hs .= $k . ': ' . $v . "\r\n";
  if (!@mail($to, $h['Subject'], $body, rtrim($hs), '-f' . $fromEmail)) throw new RuntimeException('mail() failed');
}

/**
 * fwm_deliver() + a line in the mail_log table (sent / failed + the reason), so a failed e-mail is never silent.
 * Never throws. Returns true when the e-mail was accepted by the mail server.
 * (If the mail_log table does not exist yet, sending still works; only the log line is skipped.)
 */
function fwm_send_logged(array $cfg, string $kind, ?int $ref, string $to, array $cc, string $subject, string $text, string $html, array $atts, string $replyTo, string $replyName): bool {
  $ok = false; $err = '';
  try { fwm_deliver($cfg, $to, $cc, $subject, $text, $html, $atts, $replyTo, $replyName); $ok = true; }
  catch (Throwable $e) { $err = $e->getMessage(); error_log('[furniworld mail] ' . $kind . ' to ' . $to . ': ' . $err); }
  if (function_exists('db_exec')) {
    try {
      db_exec('INSERT INTO mail_log (kind, ref_id, recipient, subject, status, error) VALUES (?,?,?,?,?,?)',
        [fwm_sub($kind, 0, 40), $ref, fwm_sub($to, 0, 190), fwm_sub($subject, 0, 255), $ok ? 'sent' : 'failed', fwm_sub($err, 0, 500)]);
    } catch (Throwable $e) { /* mail_log not created yet */ }
  }
  return $ok;
}
