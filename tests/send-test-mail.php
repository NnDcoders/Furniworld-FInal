<?php
/* ==========================================================================
   Sends ONE test e-mail with the settings in api/config.php + api/config.local.php and prints exactly what the mail server says.
   Run it from the website folder (command line only):
        C:\xampp\php\php.exe tests\send-test-mail.php your-own-address@gmail.com
   ========================================================================== */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/../api/lib/validate.php';
require __DIR__ . '/../api/lib/mail.php';

$to = $argv[1] ?? '';
if (!fwm_valid_email($to)) { echo "Usage:  php tests/send-test-mail.php your-address@example.com\n"; exit(2); }

$cfg = fw_load_config();
$s = $cfg['smtp'] ?? [];
echo "Mail settings in use\n";
echo "  sender (From) : {$cfg['from_email']}  ({$cfg['from_name']})\n";
echo '  SMTP server   : ' . ($s['host'] ?? '') . ':' . ($s['port'] ?? '') . ' (' . (($s['secure'] ?? '') ?: 'no encryption') . ")\n";
echo '  SMTP user     : ' . ($s['user'] ?? '') . '   password: ' . (empty($s['pass']) || $s['pass'] === 'PUT-THE-MAILBOX-PASSWORD-HERE' ? 'NOT SET  <-- fill it in api/config.local.php' : 'set (hidden)') . "\n";
echo '  library       : ' . (empty($s['host']) ? 'PHP mail() (no SMTP host set)' : (fwm_phpmailer_available() ? 'PHPMailer' : 'built-in SMTP sender (PHPMailer files not found in api/lib/phpmailer/src/)')) . "\n";
echo "  sending to    : $to\n\n--- conversation with the mail server ---\n";

$GLOBALS['FWM_DEBUG'] = true;
try {
  fwm_deliver($cfg, $to, [], 'Furniworld test e-mail', "This is a test e-mail from the Furniworld website.\nIf you can read this, sending works.",
    '<p>This is a test e-mail from the <b>Furniworld</b> website.</p><p>If you can read this, sending works.</p>', [], '', '');
  echo "\n\nRESULT: SENT. The mail server accepted the message. Check the inbox (and the spam folder) of $to.\n";
  exit(0);
} catch (Throwable $e) {
  echo "\n\nRESULT: FAILED  ->  " . $e->getMessage() . "\n";
  echo "Common reasons: wrong password; port and 'secure' do not match (465 = ssl, 587 = tls); From address is not the SMTP mailbox.\n";
  exit(1);
}
