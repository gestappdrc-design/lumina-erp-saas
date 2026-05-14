-- Add require_password_change column to users table
ALTER TABLE users 
ADD COLUMN require_password_change BOOLEAN DEFAULT TRUE AFTER is_active;
