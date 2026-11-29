<?php
/* ADMIN data for the admin pages: needs a signed-in admin (401 otherwise). Includes inactive/unpublished rows and personal data. */
declare(strict_types=1);
require __DIR__ . '/auth.php';
require __DIR__ . '/lib/catalog.php';

$admin = admin_api_guard();
$data  = fw_catalog_payload(true);

/* collections that arrive in later steps: present but empty so the admin screens do not break meanwhile */
foreach (['orders', 'customers', 'inquiries', 'careers', 'vendors', 'newsletter', 'media'] as $k) $data[$k] = [];

if (empty($data['settings']->adminName)) $data['settings']->adminName = $admin['name'];   // header shows who is signed in
fw_send_json(['ok' => true, 'scope' => 'admin', 'me' => $admin, 'data' => $data], true);
