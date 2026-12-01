CREATE TABLE IF NOT EXISTS biscuit_meta (
    name VARCHAR(40) PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS biscuit_projects (
    id VARCHAR(24) PRIMARY KEY,
    token VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    environment VARCHAR(20) NOT NULL,
    position INTEGER NOT NULL,
    draft LONGTEXT NOT NULL,
    analytics LONGTEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS biscuit_revisions (
    project_id VARCHAR(24) NOT NULL,
    number INTEGER NOT NULL,
    published_at VARCHAR(30) NOT NULL,
    scope VARCHAR(64) NOT NULL,
    config_hash VARCHAR(64) NOT NULL,
    hashes TEXT NOT NULL,
    config LONGTEXT NOT NULL,
    sources LONGTEXT NOT NULL,
    PRIMARY KEY (project_id, number)
);
CREATE TABLE IF NOT EXISTS biscuit_audits (
    id VARCHAR(24) PRIMARY KEY,
    project_id VARCHAR(24) NOT NULL,
    created_at VARCHAR(30) NOT NULL,
    revision INTEGER NULL,
    type VARCHAR(70) NOT NULL,
    title VARCHAR(200) NOT NULL,
    notes MEDIUMTEXT NOT NULL,
    image_hash VARCHAR(64) NULL
);
CREATE TABLE IF NOT EXISTS biscuit_audit_images (
    id VARCHAR(24) PRIMARY KEY,
    project_id VARCHAR(24) NOT NULL,
    image MEDIUMBLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS biscuit_admin_sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    password_tag VARCHAR(64) NOT NULL,
    created_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS biscuit_consent_log (
    id VARCHAR(24) PRIMARY KEY,
    project_id VARCHAR(24) NOT NULL,
    created_at BIGINT NOT NULL,
    visitor VARCHAR(16) NOT NULL,
    status VARCHAR(10) NOT NULL,
    revision INTEGER NOT NULL,
    lang VARCHAR(5) NOT NULL,
    choices TEXT NOT NULL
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
CREATE TABLE IF NOT EXISTS biscuit_state (
    id SMALLINT PRIMARY KEY,
    payload LONGTEXT NOT NULL
);
