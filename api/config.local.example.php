<?php
/* ==========================================================================
   PRIVATE mail settings.  HOW TO USE:
     1. Copy this file and name the copy   config.local.php   (same folder: api/)
     2. Put the real mailbox password in the copy.
   config.local.php is never committed to git (.gitignore) and never served by the web server (api/.htaccess),
   and it overrides the same keys in config.php. This example file contains no secrets.
   ========================================================================== */
return [
  'smtp' => [
    'host'   => 'smtp.stackmail.com',     // GlobeHost mail server (Stackmail). Its TLS certificate matches this name.
    'port'   => 465,                      // 465 with 'ssl'   |   587 with 'tls'
    'secure' => 'ssl',                    // 'ssl' | 'tls' | ''
    'user'   => 'info@furniworld.co.in',  // the mailbox that sends (full address)
    'pass'   => 'PUT-THE-MAILBOX-PASSWORD-HERE',   // if it contains a ' or a \ put a \ in front of it
  ],
  'from_email' => 'info@furniworld.co.in',   // must be the same mailbox as 'user' (or one on your own domain)
  'from_name'  => 'Furniworld',              // the name customers see
];
