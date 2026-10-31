ALTER TABLE it_users ADD COLUMN cover_id UUID;
ALTER TABLE it_users ADD CONSTRAINT it_users_cover_fk FOREIGN KEY (cover_id) REFERENCES it_images(id);
