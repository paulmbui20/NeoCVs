# Neocvs

## Local setup

    bun install
    docker exec -it mariadb mariadb -uroot -p
      CREATE DATABASE neocv;
      CREATE USER 'neocv'@'%' IDENTIFIED BY 'neocv';
      GRANT SELECT,INSERT,UPDATE,DELETE ON neocv.* TO 'neocv'@'%';
      exit
    docker exec -i mariadb sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" neocv' < schema.sql
    cp app/config.example.php app/config.php     # set your password
    bun run dev                                  # terminal 1
    php -S localhost:8000 -t public              # terminal 2

If the root password variable is not set in your container, import schema.sql with your own root password.

## Shared hosting (cPanel / DirectAdmin, PHP 8.1+, pdo_mysql, mbstring)

1. Run `bun run build` locally.
2. Create a database and user in the panel; import schema.sql in phpMyAdmin.
3. Upload .htaccess, app/ and public/ (include public/assets). Do not upload node_modules.
4. Create app/config.php with host=localhost, port 3306 and your credentials.
5. Turn on SSL and force HTTPS. If you can set the document root, point it at public/.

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

Keep `app/config.php` private and outside a publicly accessible document root when
possible. Do not use the MySQL root account for the application; grant its database
user only the permissions listed above.
