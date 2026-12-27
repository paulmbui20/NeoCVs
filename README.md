# Neocvs

A small PHP CV builder. Users create an account, fill in CV sections, see a live
preview, and save or print the CV as a PDF.

## What you need

- PHP 8.1 or later with the `pdo_mysql` and `mbstring` extensions.
- MySQL or MariaDB.
- [Bun](https://bun.sh) on your own computer. You need it only to build the CSS and
  copy the vendor assets. The server does not need Bun or Node.

## Local setup

    bun install                                  # copies jQuery and SweetAlert2 into public/assets
    docker exec -it mariadb mariadb -uroot -p
      CREATE DATABASE neocv;
      CREATE USER 'neocv'@'%' IDENTIFIED BY 'neocv';
      GRANT SELECT,INSERT,UPDATE,DELETE ON neocv.* TO 'neocv'@'%';
      exit
    docker exec -i mariadb sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" neocv' < schema.sql
    cp app/config.example.php app/config.php     # set your password
    bun run build                                # builds public/assets/app.css
    bun run dev                                  # terminal 1 (optional: rebuild CSS on change)
    php -S localhost:8000 -t public              # terminal 2

If the root password variable is not set in your container, import schema.sql with
your own root password. The local example config uses port `3307`; cPanel normally
uses port `3306`.

## Files to upload

When you push a version tag such as `v1.0.0`, GitHub Actions builds the production
CSS and creates a GitHub Release with `neocvs-v1.0.0.zip`. Download and extract
that ZIP into the cPanel location described below. The archive keeps the required
`.htaccess`, `app/` and `public/` directory layout.

The release archive contains only the files to deploy:

- `.htaccess` (for Option A below)
- `app/.htaccess`
- `app/boot.php`
- `public/index.php`
- `public/assets/app.css` (built production CSS)
- `public/assets/app.js`
- `public/assets/jquery.min.js`
- `public/assets/sweetalert2.min.js`
- `public/assets/sweetalert2.min.css`

The ZIP intentionally does not contain `app/config.php`: create it on the server
as described in step 3. It also excludes `schema.sql`, which you import into the
database in step 1, and development files such as `node_modules/`.

To publish a release, push a semantic version tag:

    git tag v1.0.0
    git push origin v1.0.0

For a manual local build instead, run `bun install` and `bun run build`; upload the
same files listed above. The server does not need Bun or Node.

## Deploy on cPanel

These steps use the cPanel tools **MySQL Databases**, **phpMyAdmin**,
**MultiPHP Manager**, **Select PHP Version**, **File Manager** and **SSL/TLS Status**.

### Step 1: Create the database and tables

1. Open **MySQL Databases** in cPanel.
2. Create a database, for example `neocv`. cPanel adds your account name in front,
   so the full name looks like `acme_neocv`.
3. Create a database user with a strong password. cPanel also adds your account
   name in front, so the user looks like `acme_neocv`.
4. In **Add User To Database**, select the user, the database, and
   **ALL PRIVILEGES**, then click **Make Changes**.
5. Open **phpMyAdmin**, click the new database, open the **Import** tab, choose your
   local `schema.sql` file, and click **Import** (or paste the contents of
   `schema.sql` into the **SQL** tab and run it). You should see three tables:
   `users`, `cvs` and `attempts`.

Write down the full database name, the full user name and the password. You need
them in step 3.

### Step 2: Select the PHP version

1. Open **MultiPHP Manager**, select your domain, and set **PHP 8.1** or later
   (8.2 or 8.3 are good choices). Click **Apply**.
2. Open **Select PHP Version** and check the **Extensions** list. `pdo_mysql` and
   `mbstring` must be on. They are usually on by default. If they are missing,
   ask your host to enable them.

### Step 3: Create `app/config.php`

This file holds the database connection. It is not in Git, so create it on the
server with **File Manager**. Do this after you upload `app/boot.php` (step 4) or
create the `app` folder yourself. The file must contain:

    <?php

    return [
        'dsn' => 'mysql:host=localhost;port=3306;dbname=acme_neocv;charset=utf8mb4',
        'user' => 'acme_neocv',
        'pass' => 'the-password-you-set-in-step-1',
    ];

Replace `acme` with your cPanel account name, and put in your real password.
Keep `host=localhost` and `port=3306` unless your host tells you otherwise.

To protect the file, set its permissions to `0600` (right-click the file in File
Manager, choose **Set Permissions**).

### Step 4: Choose where the files go

The app has a private folder (`app/`) and a public folder (`public/`). Pick one
option.

#### Option A: Main domain, document root stays at `public_html` (easiest)

Use this when your CV builder runs at your main domain, for example
`https://example.com/`.

Upload the files directly into `public_html/`, so you get this layout:

    public_html/
      .htaccess
      app/
        .htaccess
        boot.php
        config.php
      public/
        index.php
        assets/
          app.css
          app.js
          jquery.min.js
          sweetalert2.min.js
          sweetalert2.min.css

Turn on **Settings → Show Hidden Files (dotfiles)** in File Manager so you can see
and upload `.htaccess`. The `.htaccess` file in `public_html/` contains:

    Options -Indexes
    RewriteEngine On
    RewriteRule ^(?!public/)(.*)$ public/$1 [L]

It sends every web request into `public/` and keeps `app/` private. The site opens
at `https://example.com/`.

If the site returns a **500 error** right after upload, the host may block the
`Options -Indexes` line. Open `.htaccess` in File Manager and remove that line,
then save and reload the page.

#### Option B: Set the document root to `public/`

Use this when you can change the document root, for example for a subdomain such
as `cv.example.com`. The `app/` folder must be next to `public/`, because
`public/index.php` loads `../app/boot.php`.

Try to place both folders outside `public_html/`:

    /home/USER/neocv/
      app/
        .htaccess
        boot.php
        config.php
      public/
        index.php
        assets/...

Then set the document root of the domain or subdomain to
`/home/USER/neocv/public`. In this option you do **not** need `.htaccess`, and the
root `.htaccess` is not used.

If cPanel does not let you use a folder outside `public_html/`, place the files in
`public_html/neocv/` and set the document root to `public_html/neocv/public`. Keep
the included `app/.htaccess` (`Require all denied`) in place. It closes the private
folder over your main domain too.

### Step 5: Turn on HTTPS

1. Open **SSL/TLS Status** and click **Run AutoSSL** if the domain has no
   certificate yet. Wait until it shows as valid.
2. Open **Domains** and turn on **Force HTTPS Redirect** for the domain.

The app uses a secure session cookie when HTTPS is on, and it sends an HSTS
header. If your cPanel theme has no **Force HTTPS Redirect** switch, add these two
lines at the top of the root `.htaccess` (before the other rules):

    RewriteCond %{HTTPS} !=on
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

### Step 6: Test the site

1. Open `https://your-domain/`. You should see the **Log in** page with styles.
   If you use Option B with a subdomain, open that subdomain instead.
2. Open the browser developer tools (**F12**) and check the **Network** tab for
   red (404) asset requests. There should be none.
3. Click **Create an account**, register with an email and a password of at least
   10 characters, and log in.
4. Add one entry, for example in **Experience**. The status should say **Saved**
   and the live preview should show the entry.
5. Refresh the page. The entry should stay.
6. Click **Preview & download** and then **Save as PDF**. Check the PDF.
7. Click **Log out**, then log in again.

### Step 7: Keep it safe and healthy

- Never upload `app/config.php` to Git or share its password. Use the database
  user, not the MySQL root account.
- Back up the database now and then with **phpMyAdmin → Export** or cPanel
  **Backup**.
- If a page is blank, open cPanel **Metrics → Errors** and read the latest PHP
  error. The app hides error details from the browser on purpose.
- To update the app later, run `bun run build` on your computer after CSS changes,
  upload the changed files, and keep `app/config.php` as it is on the server.

### Troubleshooting

| What you see                                             | Likely cause                                                                           | What to do                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 500 error on every page                                  | Host blocks `Options -Indexes` in `.htaccess`, or the file has a syntax error          | Remove the `Options -Indexes` line, or ask the host to allow it         |
| Log in page has no styles or scripts                     | Files in `public/assets/` are missing, or the upload path is wrong                     | Upload all five asset files to the right `public/assets/` folder        |
| "Wrong email or password" with a new account             | Registration failed or the tables are missing                                          | Check that `users`, `cvs` and `attempts` exist in the database          |
| Login page throws a database error or shows a blank page | Wrong database name, user, password or host in `app/config.php`, or `pdo_mysql` is off | Fix `app/config.php`; check **Metrics → Errors** and the PHP extensions |
| "Session expired" or the page sends you back to log in   | Cookies are blocked, or you mix `http` and `https` or `www` and non-`www`              | Use one address with HTTPS only, and clear old cookies                  |
| 404 for every page except the home page                  | `.htaccess` is missing in `public_html/` (Option A)                                    | Show hidden files in File Manager and upload `.htaccess` again          |
| Option B opens the home page but `index.php` fails       | `app/` is not next to `public/`                                                        | Put `app/` and `public/` in the same parent folder                      |

## App notes

The CV editor uses tabbed sections with completion indicators, table summaries, and
SweetAlert2 add/edit dialogs. SweetAlert2 assets are copied into `public/assets`
when dependencies are installed, so the hosted app does not need a CDN. A saved CV
preview is visible beside the editor on wide screens; preview and print/PDF download
remain available from the editor on all screen sizes.

CV data is saved as JSON, so the supplied database schema does not need extra tables
for the CV fields. Server-side checks run before every save (the browser also checks
formats and timelines); invalid or oversized data is rejected rather than stored.
Jobs use `MM/YYYY`, education uses years, and certificate/registration dates use
the date picker. Technical and soft skills are comma-separated; languages have an
optional proficiency level. Phone numbers may use international formats with 7–15
digits, and LinkedIn/GitHub links must be HTTPS URLs.

The editor uses semantic tabs and tables, labelled modal controls, keyboard
navigation, visible focus, and reduced-motion styling. Review the finished interface
with keyboard-only navigation and assistive technology before deployment; WCAG
conformance depends on the deployed theme, content, and browser/assistive-technology
combinations.

The content security policy keeps scripts self-hosted and blocks inline scripts.
It permits inline styles for SweetAlert2's dialog positioning and the dynamic
completion indicators; do not add inline JavaScript or third-party script hosts.
