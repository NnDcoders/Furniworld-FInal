<?php
/* ==========================================================================
   Furniworld — Step 8: ADMIN "FORGOT PASSWORD" with a one-time code sent by e-mail.
   The code (6 digits, valid 10 minutes, 5 wrong guesses, single use) goes to the e-mail saved on that admin account (admins.email).
   Nothing here ever reveals whether a username exists: the visitor always sees the same messages.
     fw_reset_request($username)                       sends a code (silently does nothing for unknown / disabled accounts or when rate-limited)
     fw_reset_verify($username, $code, $new, $again)   [ok, message]   sets the new password
   ========================================================================== */
declare(strict_types=1);
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/mail.php';

if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(403); exit; }

const FW_RESET_TTL_MIN      = 10;
const FW_RESET_MAX_TRIES    = 5;
const FW_RESET_PER_HOUR     = 3;      // codes per account per hour
const FW_RESET_IP_PER_HOUR  = 6;      // codes per visitor connection per hour
const FW_RESET_COOLDOWN_SEC = 60;     // minimum gap between two codes

function fw_reset_html(string $title, string $body): string {
  return '<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1b4d;max-width:560px;margin:auto;border:1px solid #e3e8f3;border-radius:10px;overflow:hidden">'
       . '<div style="background:#0b1b4d;color:#fff;padding:16px 22px;font-size:18px"><b style="color:#e6b54a">Furni</b>world &nbsp;<span style="font-size:12px;opacity:.7">Admin</span></div>'
       . '<div style="padding:22px;font-size:14px;line-height:1.6"><h2 style="margin:0 0 12px;font-size:18px">' . $title . '</h2>' . $body . '</div></div>';
}
/** the e-mail address saved on THAT admin account (admins.email); '' if none */
function fw_reset_admin_email(int $adminId): string { return trim((string)db_val('SELECT email FROM admins WHERE id = ?', [$adminId])); }

/** never throws and never tells the visitor anything */
function fw_reset_request(string $username): void {
  try {
    $username = cut(trim($username), 50);
    $row = $username === '' ? null : db_row('SELECT id, username, name, is_active FROM admins WHERE username = ?', [$username]);
    if (!$row || (int)$row['is_active'] !== 1) { usleep(random_int(300000, 800000)); return; }   // same look and similar duration as a real request
    $id = (int)$row['id']; $ip = client_ip();

    if ((int)db_val('SELECT COUNT(*) FROM admin_password_resets WHERE ip = ? AND created_at > (NOW() - INTERVAL 1 HOUR)', [$ip]) >= FW_RESET_IP_PER_HOUR) return;
    if ((int)db_val('SELECT COUNT(*) FROM admin_password_resets WHERE admin_id = ? AND created_at > (NOW() - INTERVAL 1 HOUR)', [$id]) >= FW_RESET_PER_HOUR) return;
    $gap = db_val('SELECT TIMESTAMPDIFF(SECOND, MAX(created_at), NOW()) FROM admin_password_resets WHERE admin_id = ?', [$id]);
    if ($gap !== null && (int)$gap < FW_RESET_COOLDOWN_SEC) return;

    $to = fw_reset_admin_email($id);
    if (!fwm_valid_email($to)) { error_log('[furniworld reset] admin ' . $row['username'] . ' has no valid e-mail (admins.email)'); return; }

    $otp = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    db_exec('UPDATE admin_password_resets SET used_at = NOW() WHERE admin_id = ? AND used_at IS NULL', [$id]);          // an older code stops working
    db_exec('INSERT INTO admin_password_resets (admin_id, otp_hash, expires_at, ip) VALUES (?, ?, (NOW() + INTERVAL ' . FW_RESET_TTL_MIN . ' MINUTE), ?)', [$id, password_hash($otp, PASSWORD_DEFAULT), $ip]);
    audit($id, 'password_reset_requested', 'admins', $id);

    $cfg = fw_load_config(); $h = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    $text = "Your Furniworld admin password reset code is: " . $otp . "\n\nIt is valid for " . FW_RESET_TTL_MIN . " minutes and can be used once.\nRequested for the account: " . $row['username'] . " (from IP " . $ip . ")\n\nIf you did not ask for this, ignore this e-mail: your password has NOT been changed. Do not share this code with anyone.\n";
    $html = fw_reset_html('Your password reset code',
      '<p>Use this code to reset the password of the admin account <b>' . $h($row['username']) . '</b>:</p>'
      . '<p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:14px 0;color:#0b1b4d">' . $otp . '</p>'
      . '<p>It is valid for ' . FW_RESET_TTL_MIN . ' minutes and can be used once.</p>'
      . '<p style="color:#b24a3a">If you did not ask for this, ignore this e-mail: your password has <b>not</b> been changed. Never share this code with anyone.</p>'
      . '<p style="font-size:12px;color:#5b6785">Requested from IP ' . $h($ip) . '</p>');
    fwm_send_logged($cfg, 'admin_reset', $id, $to, [], '[' . $cfg['site_name'] . '] Admin password reset code', $text, $html, [], '', '');
  } catch (Throwable $e) { error_log('[furniworld reset] request: ' . $e->getMessage()); }
}

/** @return array [bool ok, string message] */
function fw_reset_verify(string $username, string $otp, string $new, string $again): array {
  $fail = 'The code is incorrect or has expired. Please request a new code.';
  $username = cut(trim($username), 50); $otp = preg_replace('/\s+/', '', $otp) ?? '';
  if (!preg_match('/^\d{6}$/', $otp)) return [false, 'Enter the 6-digit code from the e-mail.'];
  if ($new !== $again) return [false, 'The two passwords do not match.'];
  if (strlen($new) < 12) return [false, 'The new password must be at least 12 characters.'];
  if (strlen($new) > 72) return [false, 'The new password can be at most 72 characters.'];
  if (strcasecmp($new, $username) === 0) return [false, 'The password cannot be the same as the username.'];

  try {
    $id = db_transaction(function () use ($username, $otp, $new): int {
      $admin = db_row('SELECT id, is_active FROM admins WHERE username = ?', [$username]);
      $r = $admin ? db_row('SELECT * FROM admin_password_resets WHERE admin_id = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY id DESC LIMIT 1 FOR UPDATE', [(int)$admin['id']]) : null;
      if (!$admin || (int)$admin['is_active'] !== 1 || !$r) { password_verify($otp, FW_DUMMY_HASH); return 0; }          // same work either way
      if ((int)$r['attempts'] >= FW_RESET_MAX_TRIES) return 0;
      db_exec('UPDATE admin_password_resets SET attempts = attempts + 1 WHERE id = ?', [(int)$r['id']]);                 // counted even when the guess is wrong (the transaction still commits)
      if (!password_verify($otp, (string)$r['otp_hash'])) return 0;
      db_exec('UPDATE admins SET password = ?, password_changed_at = NOW() WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), (int)$admin['id']]);
      db_exec('UPDATE admin_password_resets SET used_at = NOW() WHERE admin_id = ? AND used_at IS NULL', [(int)$admin['id']]);
      db_exec('DELETE FROM login_attempts WHERE username = ?', [hash('sha256', strtolower($username))]);                   // an admin who just proved ownership is not locked out
      return (int)$admin['id'];
    });
  } catch (Throwable $e) { error_log('[furniworld reset] verify: ' . $e->getMessage()); return [false, 'Something went wrong. Please try again.']; }

  if ($id === 0) return [false, $fail];
  audit($id, 'password_reset_done', 'admins', $id);
  try {                                                                      // tell the owner, so a reset they did not do is noticed
    $to = fw_reset_admin_email($id);
    if (fwm_valid_email($to)) {
      $cfg = fw_load_config();
      fwm_send_logged($cfg, 'admin_reset_done', $id, $to, [], '[' . $cfg['site_name'] . '] Your admin password was changed',
        "The password of the admin account " . $username . " was just changed (IP " . client_ip() . ").\nIf this was not you, contact your developer immediately.\n",
        fw_reset_html('Your admin password was changed', '<p>The password of the admin account <b>' . htmlspecialchars($username, ENT_QUOTES, 'UTF-8') . '</b> was just changed.</p><p style="color:#b24a3a">If this was not you, contact your developer immediately.</p>'), [], '', '');
    }
  } catch (Throwable $e) { error_log('[furniworld reset] notice: ' . $e->getMessage()); }
  return [true, ''];
}