<?php
require __DIR__ . '/../api/auth.php';
send_security_headers();
auth_start();

if (admin_current()) { header('Location: dashboard.php'); exit; }     // already signed in

/* Post/Redirect/Get: a failed login redirects back to this page, so pressing refresh (F5) only reloads the page.
   It never re-sends the form, so a refresh can no longer count as one more failed attempt. */
$error = ''; $user = ''; $okMsg = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
  $user = cut(trim((string)($_POST['username'] ?? '')), 50);
  if (!isset($_COOKIE[FW_SESSION_NAME])) {
    $error = 'Your browser must allow cookies to sign in. Please enable them and try again.';   // no session cookie: a redirect could not carry the message
  } else {
    if (!csrf_valid($_POST['csrf'] ?? null)) {
      $_SESSION['login_flash'] = ['error' => 'Your session expired. Please try again.', 'user' => $user];
    } else {
      [$ok, $msg] = admin_login($user, (string)($_POST['password'] ?? ''));
      if ($ok) { header('Location: dashboard.php'); exit; }
      $_SESSION['login_flash'] = ['error' => $msg, 'user' => $user];
    }
    header('Location: login.php', true, 303);
    exit;
  }
} else {
  $flash = $_SESSION['login_flash'] ?? null;          // shown once, then forgotten
  unset($_SESSION['login_flash']);
  $error = is_array($flash) ? (string)($flash['error'] ?? '') : '';
  $user  = is_array($flash) ? (string)($flash['user'] ?? '') : '';
  $okMsg = is_array($flash) ? (string)($flash['ok'] ?? '') : '';
}
?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="utf-8">
    <meta name="color-scheme" content="light only">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">

    <title>Admin Login · Furniworld</title>

    <!-- CSS Stylesheets -->
    <link rel="stylesheet" href="../css/fonts.css?v=15">
    <link rel="stylesheet" href="../css/bootstrap-icons.css?v=15">
    <link rel="stylesheet" href="../css/admin.css?v=15">

    <!-- Favicon -->
    <link rel="icon" href="../assets/brand/favicon-192.png">
</head>

<body data-admin="login">

    <!-- Admin Login Container -->
    <div class="login">

        <div class="lb">

            <!-- Brand / Logo -->
            <h1>
                FURNI<b style="color:#b18a63">WORLD</b>
            </h1>

            <p style="text-align:center; color:#7b756e; margin-top:.3rem">
                Admin dashboard
            </p>

            <!-- Login Form -->
            <form
                class="f"
                id="lf"
                method="post"
                action="login.php"
            >

                <!-- CSRF Protection Token -->
                <input
                    type="hidden"
                    name="csrf"
                    value="<?= e(csrf_token()) ?>"
                >

                <!-- Username Field -->
                <div>
                    <label for="u">Username</label>

                    <input
                        id="u"
                        name="username"
                        value="<?= e($user) ?>"
                        autocomplete="username"
                        maxlength="50"
                        required
                        <?= $user === '' ? 'autofocus' : '' ?>
                    >
                </div>

                <!-- Password Field -->
                <div>
                    <label for="p">Password</label>

                    <input
                        id="p"
                        name="password"
                        type="password"
                        autocomplete="current-password"
                        maxlength="200"
                        required
                        <?= $user !== '' ? 'autofocus' : '' ?>
                    >
                </div>

                <?php if ($okMsg !== ''): ?><p style="color:#2f7a4a; font-weight:600" role="status"><?= e($okMsg) ?></p><?php endif; ?>

                <!-- Login Error Message -->
                <p
                    id="le"
                    style="color:#b24a3a; font-weight:600"
                    role="alert"
                >
                    <?= e($error) ?>
                </p>

                <!-- Submit Button -->
                <button
                    class="btn ac"
                    style="justify-content:center"
                >
                    Sign in
                </button>

                <p style="text-align:center; margin-top:1rem"><a href="forgot.php">Forgot your password?</a></p>

            </form>

        </div>

    </div>

    <!-- JavaScript Files -->
    <script src="../js/config.js?v=15"></script>
    <script src="../js/options.js?v=15"></script>
    <script src="../js/store.js?v=15"></script>
    <script src="../js/content.js?v=15"></script>
    <script src="../js/admin.js?v=15"></script>
    <script src="../js/admin-extra.js?v=15"></script>

</body>
</html>