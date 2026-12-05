<?php
/* Admin "Forgot password": step 1 = enter the username, step 2 = enter the e-mailed code and choose a new password.
   Post/Redirect/Get like the login page. The visitor never learns whether a username exists. */
require __DIR__ . '/../api/auth.php';
require __DIR__ . '/../api/lib/adminreset.php';
send_security_headers();
auth_start();

if (admin_current()) { header('Location: dashboard.php'); exit; }

$step = !empty($_SESSION['reset_user']) ? 2 : 1;
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
  if (!isset($_COOKIE[FW_SESSION_NAME])) { $_SESSION['reset_flash'] = ['error' => 'Your browser must allow cookies. Please enable them and try again.']; }
  elseif (!csrf_valid($_POST['csrf'] ?? null)) { $_SESSION['reset_flash'] = ['error' => 'Your session expired. Please try again.']; }
  else {
    $action = (string)($_POST['action'] ?? '');
    if ($action === 'restart') { unset($_SESSION['reset_user']); }
    elseif ($action === 'request') {
      $u = cut(trim((string)($_POST['username'] ?? '')), 50);
      if ($u === '') { $_SESSION['reset_flash'] = ['error' => 'Enter your username.']; }
      else {
        fw_reset_request($u);
        $_SESSION['reset_user'] = $u;
        $_SESSION['reset_flash'] = ['ok' => 'If this account exists, a 6-digit code has been sent to its registered e-mail address. It is valid for ' . FW_RESET_TTL_MIN . ' minutes.'];
      }
    } elseif ($action === 'verify' && !empty($_SESSION['reset_user'])) {
      [$ok, $msg] = fw_reset_verify((string)$_SESSION['reset_user'], (string)($_POST['otp'] ?? ''), (string)($_POST['password'] ?? ''), (string)($_POST['password2'] ?? ''));
      if ($ok) {
        unset($_SESSION['reset_user']);
        session_regenerate_id(true);
        $_SESSION['login_flash'] = ['ok' => 'Your password was changed. Please sign in with the new password.', 'user' => ''];
        header('Location: login.php', true, 303); exit;
      }
      $_SESSION['reset_flash'] = ['error' => $msg];
    }
  }
  header('Location: forgot.php', true, 303); exit;
}
$flash = $_SESSION['reset_flash'] ?? null; unset($_SESSION['reset_flash']);
$error = is_array($flash) ? (string)($flash['error'] ?? '') : '';
$okMsg = is_array($flash) ? (string)($flash['ok'] ?? '') : '';
$step  = !empty($_SESSION['reset_user']) ? 2 : 1;
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="color-scheme" content="light only">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>Reset password · Furniworld Admin</title>
    <link rel="stylesheet" href="../css/fonts.css?v=15">
    <link rel="stylesheet" href="../css/bootstrap-icons.css?v=15">
    <link rel="stylesheet" href="../css/admin.css?v=15">
    <link rel="icon" href="../assets/brand/favicon-192.png">
</head>
<body data-admin="login">
    <div class="login">
        <div class="lb">
            <h1>FURNI<b style="color:#b18a63">WORLD</b></h1>
            <p style="text-align:center; color:#7b756e; margin-top:.3rem">Reset admin password</p>

            <?php if ($step === 1): ?>
            <form class="f" method="post" action="forgot.php">
                <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
                <input type="hidden" name="action" value="request">
                <p style="color:#7b756e;font-size:.92rem">Enter your username. We will e-mail a 6-digit code to the e-mail address registered for that account.</p>
                <div>
                    <label for="u">Username</label>
                    <input id="u" name="username" autocomplete="username" maxlength="50" required autofocus>
                </div>
                <p style="color:#b24a3a; font-weight:600" role="alert"><?= e($error) ?></p>
                <button class="btn ac" style="justify-content:center">Send code</button>
                <p style="text-align:center;margin-top:1rem"><a href="login.php">Back to sign in</a></p>
            </form>
            <?php else: ?>
            <form class="f" method="post" action="forgot.php" autocomplete="off">
                <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
                <input type="hidden" name="action" value="verify">
                <?php if ($okMsg !== ''): ?><p style="color:#2f7a4a; font-weight:600" role="status"><?= e($okMsg) ?></p><?php endif; ?>
                <div>
                    <label for="o">6-digit code</label>
                    <input id="o" name="otp" inputmode="numeric" pattern="[0-9 ]{6,8}" maxlength="8" autocomplete="one-time-code" required autofocus>
                </div>
                <div>
                    <label for="p1">New password (12–72 characters)</label>
                    <input id="p1" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required>
                </div>
                <div>
                    <label for="p2">Repeat new password</label>
                    <input id="p2" name="password2" type="password" autocomplete="new-password" minlength="12" maxlength="72" required>
                </div>
                <p style="color:#b24a3a; font-weight:600" role="alert"><?= e($error) ?></p>
                <button class="btn ac" style="justify-content:center">Change password</button>
            </form>
            <form method="post" action="forgot.php" style="text-align:center;margin-top:1rem">
                <input type="hidden" name="csrf" value="<?= e(csrf_token()) ?>">
                <input type="hidden" name="action" value="restart">
                <button type="submit" style="background:none;border:0;color:#0b1b4d;text-decoration:underline;cursor:pointer;font:inherit">Didn't get a code? Start again</button>
                <span style="color:#7b756e;font-size:.85rem;display:block;margin-top:.3rem">You can ask for a new code once a minute.</span>
            </form>
            <?php endif; ?>
        </div>
    </div>
</body>
</html>