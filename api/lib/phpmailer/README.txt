PHPMailer goes in this folder.

1. Download the latest release ZIP from https://github.com/PHPMailer/PHPMailer/releases  ("Source code (zip)")
2. Open the ZIP, go into its  src  folder, and copy THESE THREE FILES into  api/lib/phpmailer/src/  :
       Exception.php
       PHPMailer.php
       SMTP.php
   (so you end up with api/lib/phpmailer/src/PHPMailer.php  etc.)
3. Nothing else is needed. No Composer, no settings.

If the three files are not here, the website still sends e-mail with its built-in SMTP sender.
As soon as they are here, the website uses PHPMailer automatically.
