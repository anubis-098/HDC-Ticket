ALTER TYPE "ItRole" ADD VALUE 'DEPARTMENT';
ALTER TABLE it_users ADD COLUMN employee_id VARCHAR(8), ADD COLUMN email VARCHAR(254), ADD COLUMN department_id UUID REFERENCES departments(id), ADD COLUMN avatar_id UUID, ADD COLUMN presence VARCHAR(10) NOT NULL DEFAULT 'ONLINE', ADD COLUMN last_seen_at TIMESTAMPTZ(3);
CREATE UNIQUE INDEX it_users_employee_id_key ON it_users(employee_id);
CREATE TABLE it_images (id UUID PRIMARY KEY, owner_id UUID NOT NULL REFERENCES it_users(id), mime VARCHAR(40) NOT NULL, data BYTEA NOT NULL, created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CHECK (octet_length(data) <= 8388608));
ALTER TABLE it_users ADD CONSTRAINT it_users_avatar_fk FOREIGN KEY (avatar_id) REFERENCES it_images(id);
ALTER TABLE it_chat_messages ADD COLUMN ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE, ADD COLUMN image_id UUID UNIQUE REFERENCES it_images(id);
CREATE INDEX it_chat_messages_ticket_id_created_at_idx ON it_chat_messages(ticket_id, created_at);
CREATE TABLE it_chat_reads (message_id UUID NOT NULL REFERENCES it_chat_messages(id) ON DELETE CASCADE, user_id UUID NOT NULL REFERENCES it_users(id), read_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(message_id, user_id));
