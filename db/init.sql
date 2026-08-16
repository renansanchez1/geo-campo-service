CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE employees (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id  uuid NOT NULL REFERENCES employees(id),
  platform     text NOT NULL, -- android | ios
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE work_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id  uuid NOT NULL REFERENCES employees(id),
  device_id    uuid NOT NULL REFERENCES devices(id),
  started_at   timestamptz NOT NULL,
  ended_at     timestamptz -- null = sessão ativa
);

CREATE TABLE location_points (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id   uuid NOT NULL REFERENCES work_sessions(id),
  employee_id  uuid NOT NULL REFERENCES employees(id),
  geom         geometry(Point, 4326) NOT NULL,
  accuracy_m   real,
  speed_kmh    real,
  battery_pct  smallint,
  recorded_at  timestamptz NOT NULL, -- horário no dispositivo
  received_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_points_session_time ON location_points (session_id, recorded_at);
CREATE INDEX idx_points_geom ON location_points USING gist (geom);

-- Seed de desenvolvimento 
INSERT INTO employees (id, name)
VALUES ('11111111-1111-1111-1111-111111111111', 'Funcionário de teste');

INSERT INTO devices (id, employee_id, platform)
VALUES ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'android');
