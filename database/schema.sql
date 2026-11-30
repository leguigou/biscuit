CREATE TABLE IF NOT EXISTS biscuit_state (
    id SMALLINT PRIMARY KEY,
    payload LONGTEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS biscuit_login_attempts (
    ip_key VARCHAR(64) PRIMARY KEY,
    expires_at BIGINT NOT NULL,
    attempts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS biscuit_updates (
    id VARCHAR(32) PRIMARY KEY,
    tag VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL,
    requested_at VARCHAR(30) NOT NULL,
    finished_at VARCHAR(30) NULL
);
CREATE TABLE IF NOT EXISTS biscuit_audit_images (
    id VARCHAR(24) PRIMARY KEY,
    project_id VARCHAR(24) NOT NULL,
    image MEDIUMBLOB NOT NULL
);
