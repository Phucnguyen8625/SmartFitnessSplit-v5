-- Chạy bằng root trong Workbench trên máy có schema smart_fitness và tài khoản V2.
GRANT REFERENCES ON `smart\_fitness`.* TO 'fitness'@'127.0.0.1';
SHOW GRANTS FOR 'fitness'@'127.0.0.1';
