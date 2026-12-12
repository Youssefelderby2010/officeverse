-- Migration 0004: 3D Avatar Identity System & Navigable Virtual Office State
-- Non-destructive upgrade preserving all existing users, rooms, tenants, and records.

ALTER TABLE users ADD COLUMN avatar_config_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN avatar_x REAL NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN avatar_z REAL NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN avatar_yaw REAL NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN avatar_action TEXT NOT NULL DEFAULT 'idle';

-- Seed tailored 3D business avatars and initial virtual lobby positions for demo accounts only
UPDATE users
SET avatar_config_json = '{"genderPresentation":"masculine","faceShape":"defined","eyeStyle":"confident","hairStyle":"executive_part","hairColor":"#1E1B24","skinTone":"#D29972","outfitStyle":"executive_suit","outfitPrimary":"#0F172A","outfitSecondary":"#E2E8F0","accentColor":"#2563EB","accessory":"glasses_rect"}',
    avatar_x = -2.2,
    avatar_z = 1.4,
    avatar_yaw = 0.35,
    avatar_action = 'greeting'
WHERE id = 'usr_noor_admin' AND avatar_config_json = '{}';

UPDATE users
SET avatar_config_json = '{"genderPresentation":"feminine","faceShape":"oval","eyeStyle":"focused","hairStyle":"hijab_drape","hairColor":"#1E293B","skinTone":"#E8BA97","outfitStyle":"modern_blazer","outfitPrimary":"#312E81","outfitSecondary":"#F8FAFC","accentColor":"#7C3AED","accessory":"ar_visor"}',
    avatar_x = 2.4,
    avatar_z = -1.2,
    avatar_yaw = -0.6,
    avatar_action = 'sitting'
WHERE id = 'usr_noor_eng' AND avatar_config_json = '{}';

UPDATE users
SET avatar_config_json = '{"genderPresentation":"masculine","faceShape":"square","eyeStyle":"warm","hairStyle":"cropped_fade","hairColor":"#27201C","skinTone":"#C68B63","outfitStyle":"smart_vest","outfitPrimary":"#1E293B","outfitSecondary":"#94A3B8","accentColor":"#38BDF8","accessory":"glasses_round"}',
    avatar_x = 0.8,
    avatar_z = 2.6,
    avatar_yaw = -2.7,
    avatar_action = 'idle'
WHERE id = 'usr_noor_des' AND avatar_config_json = '{}';

UPDATE users
SET avatar_config_json = '{"genderPresentation":"feminine","faceShape":"soft","eyeStyle":"warm","hairStyle":"sleek_bob","hairColor":"#3B261E","skinTone":"#F0C8A8","outfitStyle":"executive_suit","outfitPrimary":"#1E1B4B","outfitSecondary":"#F1F5F9","accentColor":"#A855F7","accessory":"id_lanyard"}',
    avatar_x = -4.0,
    avatar_z = -0.8,
    avatar_yaw = 1.1,
    avatar_action = 'idle'
WHERE id = 'usr_noor_ops' AND avatar_config_json = '{}';

UPDATE users
SET avatar_config_json = '{"genderPresentation":"masculine","faceShape":"defined","eyeStyle":"confident","hairStyle":"headscarf_tailored","hairColor":"#F8FAFC","skinTone":"#D29972","outfitStyle":"formal_thobe","outfitPrimary":"#F1F5F9","outfitSecondary":"#1E293B","accentColor":"#D97706","accessory":"glasses_rect"}',
    avatar_x = 0,
    avatar_z = 0,
    avatar_yaw = 0,
    avatar_action = 'idle'
WHERE id = 'usr_owner' AND avatar_config_json = '{}';

UPDATE users
SET avatar_config_json = '{"genderPresentation":"masculine","faceShape":"square","eyeStyle":"confident","hairStyle":"executive_part","hairColor":"#1A181D","skinTone":"#B57850","outfitStyle":"formal_thobe","outfitPrimary":"#0F172A","outfitSecondary":"#CBD5E1","accentColor":"#7C3AED","accessory":"id_lanyard"}',
    avatar_x = 1.5,
    avatar_z = 1.0,
    avatar_yaw = -0.5,
    avatar_action = 'idle'
WHERE id = 'usr_atlas_admin' AND avatar_config_json = '{}';
