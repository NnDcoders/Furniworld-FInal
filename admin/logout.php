<?php
require __DIR__ . '/../api/auth.php';
send_security_headers();
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && csrf_valid($_POST['csrf'] ?? null)) admin_logout();
header('Location: login.php');
exit;
