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
