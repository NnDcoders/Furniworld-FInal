# Furniworld — PHP backend integration notes

## What was removed
- `.git` folder, `js/data.js` (157 KB demo seed data), `js/photos.js`, `tools/`, `assets/photos/`
- Browser database (localStorage), seed/migration code, cart-in-browser, order/mail flags in sessionStorage
- Client-side admin login (hard-coded `admin / FurniWorld@123`), "Reset demo data" buttons, backup/restore, storage-size meter
- Image resize-to-base64 code (images are no longer stored inside the browser)

## Where the PHP connection goes
All data reads/writes in the site pass through the `DB` object in **`js/store.js`**
(`getData`, `saveData`, `addItem`, `updateItem`, `deleteItem`, `getItemById`).
Each method is an empty stub marked `TODO PHP`. Collections used:
products, categories, orders, customers, inquiries, careers, vendors, feedback, gallery,
projects, services, team, newsletter, content (object), settings (object), cart, user.

Other `TODO PHP` markers:
| File | What is needed |
|---|---|
| `js/store.js` → `Media.process()` | upload the image to a PHP endpoint, return the saved path |
| `js/admin.js` → `A.guard()` | admin session must be verified by PHP before admin pages are served |
| `admin/login.html` | form now POSTs `username` / `password` to `admin/login.php` (create it); sign-out links to `admin/logout.php` |
| `js/admin-extra.js` → `A.replaceImg()` | replace an image path everywhere in the database |
| `js/content.js` → `EDIT` | true only when a PHP admin session is active (live-edit mode) |

Until these are filled, the pages load with no data (empty shop, empty admin tables).

## Kept as is
- E-mail: `api/send-mail.php`, `api/config.php`, `js/mailer.js`, mail routes in `js/config.js`
- Site contact details / social links in `js/config.js`
- All design, CSS, fonts, images in `assets/`

## Step 5 — Orders & checkout (server-side)

1. **Database:** in phpMyAdmin (SQL tab) run `database/step5-orders.sql`. It only adds two columns (`request_id`, `ip`) and three indexes to the existing `orders` table; `customers` and `order_items` are used as they are.
2. **Mail:** `api/config.php` must contain ONE `<?php` block only (a duplicate block was removed). For production set `'site_url'` to `https://furniworld.co.in` and fill the `smtp` section; checkout e-mails use the same settings as the contact forms.
3. **Prove the pricing matches the browser:** `php tests/pricing-parity.php` must end with `ALL <n> CASES MATCH`. Re-run `node tests/make-fixtures.js` first if you ever change `js/options.js`. If you change the smart default options in `js/options.js`, change `fw_opt_defaults()` in `api/lib/options.php` the same way.
4. **How an order flows:** browser cart (localStorage, choices only) -> `api/order.php` -> `api/lib/orders.php` locks the products, prices every line, checks stock, saves customer + order + items, reduces stock, then answers; the confirmation e-mails are sent after the answer.
5. **Limits:** 8 orders per IP per hour, 10 per e-mail address per day (see the constants at the top of `api/lib/orders.php`).
6. **Not yet:** changing an order's status / cancelling and returning stock is Step 7. Until then the admin Orders screen is read-only.

## Step 6 — Public forms (saved + e-mailed)

1. **No database change.** The forms use the existing `inquiries`, `career_applications`, `vendor_applications`, `feedback` and `newsletter_subscribers` tables.
2. **Where each form goes (saved first, then e-mailed, info@ always copied):** General inquiry tab and Services page -> `sales@` | Vendor registration -> `purchase@` | Careers -> `hr@` | Feedback -> `cc@` | Newsletter -> `info@`. To change one, add/edit its key in `'routes'` in `api/config.php` (`inquiry`, `vendor`, `careers`, `feedback`, `newsletter`).
3. **Resumes / portfolios** are saved in `storage/applications/` (blocked from the web by `storage/.htaccess`, random file names) and also attached to the e-mail. On nginx, `.htaccess` is ignored: block `/storage/` in the server config instead. The upload limit is `max_file_mb` in `config.php` (5) but PHP's own `upload_max_filesize` / `post_max_size` must be at least that.
4. **Feedback** is saved as `Pending` and only appears on the website after you approve it in the admin panel.
5. **Spam protection:** hidden honeypot field + `rate_limit` submissions per IP per 10 minutes (`config.php`).
6. **E-mail needs a working mail setup** (SMTP in `config.php`). If e-mail fails the submission is still saved, the error is written to the PHP error log, and it appears in the admin panel.
7. `api/send-mail.php` is no longer used by any page. It will be removed in Step 8.

## Mail — SMTP with PHPMailer (GlobeHost / Stackmail)

1. **PHPMailer files:** download the release ZIP from github.com/PHPMailer/PHPMailer/releases and copy `src/Exception.php`, `src/PHPMailer.php`, `src/SMTP.php` into `api/lib/phpmailer/src/` (see the README.txt there). Without them the site uses its built-in SMTP sender.
2. **Password file:** copy `api/config.local.example.php` to `api/config.local.php` and put the `info@furniworld.co.in` mailbox password in it. This file is git-ignored and blocked from the web. Server: `smtp.stackmail.com`, port 465, `ssl` (or port 587, `tls`).
3. **Database:** run `database/step6b-mail-log.sql` (creates `mail_log`: one row per e-mail, sent or failed + reason; also needed for the automatic "we received your message" replies).
4. **Test:** `php tests/send-test-mail.php your-address@gmail.com` prints the whole conversation with the mail server.
5. **DNS (GlobeHost panel):** SPF must include `spf.stackmail.com` (it does). Enable DKIM for furniworld.co.in (selector `s1`). A DMARC record with policy `none` is recommended. If you ever send through another provider (for example Brevo), add that provider to SPF as well.
6. **Who gets what:** team mails go to the mailboxes in `routes` (see Step 6). Visitors get a short automatic reply (inquiry, vendor, careers, feedback, newsletter) and customers get the order confirmation. Replies to automatic mails go to the team mailbox. Check failures in the `mail_log` table (`status = 'failed'`).
