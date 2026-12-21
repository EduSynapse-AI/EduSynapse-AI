-- EduSynapse AI: upgrade a MILESTONE 2 database to the 85% build (safe to run more than once).
-- Adds: expenses, forecasts, branch_kpi_snapshots, and outcome columns on ai_recommendations.
-- Usage: mysql -u root -p < database/milestone3_upgrade.sql      (then load sample_data.sql for demo data)
USE edusynapse_db;

SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='edusynapse_db' AND TABLE_NAME='ai_recommendations' AND COLUMN_NAME='outcome_status');
SET @ddl = IF(@has = 0, 'ALTER TABLE ai_recommendations ADD COLUMN outcome_status VARCHAR(20) NULL AFTER decision_note', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='edusynapse_db' AND TABLE_NAME='ai_recommendations' AND COLUMN_NAME='outcome_note');
SET @ddl = IF(@has = 0, 'ALTER TABLE ai_recommendations ADD COLUMN outcome_note VARCHAR(255) NULL AFTER outcome_status', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='edusynapse_db' AND TABLE_NAME='ai_recommendations' AND COLUMN_NAME='outcome_evaluated_at');
SET @ddl = IF(@has = 0, 'ALTER TABLE ai_recommendations ADD COLUMN outcome_evaluated_at DATETIME NULL AFTER outcome_note', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS expenses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT NOT NULL,
  category VARCHAR(30) NOT NULL,          -- SALARY | RENT | UTILITIES | MAINTENANCE | MARKETING | OTHER
  amount DECIMAL(12,2) NOT NULL,
  expense_date DATE NOT NULL,
  description VARCHAR(255),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_exp_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT chk_exp_amount CHECK (amount >= 0),
  INDEX idx_exp_branch_date (branch_id, expense_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS forecasts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  run_id VARCHAR(40),
  branch_id BIGINT NULL,
  course_id BIGINT NULL,
  period_start DATE NOT NULL,             -- first day of the forecast month
  predicted_applications DECIMAL(8,1) NOT NULL,
  lower_applications DECIMAL(8,1) NOT NULL,
  upper_applications DECIMAL(8,1) NOT NULL,
  predicted_admissions DECIMAL(8,1) NOT NULL,
  method VARCHAR(40) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fc_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE,
  CONSTRAINT fk_fc_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  INDEX idx_fc_branch_period (branch_id, period_start)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS branch_kpi_snapshots (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT NOT NULL,
  snapshot_date DATE NOT NULL,
  active_students INT NOT NULL,
  attendance_pct DECIMAL(5,1),
  avg_score_pct DECIMAL(5,1),
  capacity_utilization_pct DECIMAL(5,1),
  students_per_faculty DECIMAL(6,2),
  admission_conversion_pct DECIMAL(5,1),
  resource_availability_pct DECIMAL(5,1),
  run_id VARCHAR(40),
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kpi_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE,
  UNIQUE KEY uq_kpi_branch_day (branch_id, snapshot_date)
) ENGINE=InnoDB;
