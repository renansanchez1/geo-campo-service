# Geolocalização de equipes de campo

> Microsserviço de rastreamento de funcionários em campo, vinculado à jornada de trabalho, com painel web de acompanhamento em tempo real. *(Nome do projeto provisório — renomear conforme padrão interno.)*

## Visão geral

Funcionários que atuam em campo batem o ponto de entrada pelo app mobile e, a partir desse momento, o dispositivo passa a enviar a localização ao backend em intervalos regulares. Os gestores acompanham cada funcionário em um mapa em tempo real no painel web. Na batida de saída, a coleta é encerrada.

O sistema é composto por três partes:

1. **App mobile** — coleta a localização em segundo plano e envia ao backend, com tolerância a falta de sinal.
2. **Serviço de localização** (este repositório) — recebe, valida, armazena e distribui as posições.
3. **Painel web** — mapa em tempo real com a posição e o status de cada funcionário.

Princípio central do projeto: **só existe rastreamento com sessão de trabalho ativa**. A regra é aplicada no servidor (pings sem sessão ativa são rejeitados), não apenas no app.

## Arquitetura

```mermaid
flowchart LR
    subgraph campo [Campo]
        APP["App do funcionário<br/>(ponto + GPS em segundo plano)"]
    end

    subgraph backend [Backend]
        API["Serviço de localização<br/>(Node.js / NestJS)"]
        PG[("PostgreSQL + PostGIS<br/>histórico de trajetos")]
        RD[("Redis<br/>última posição + pub/sub")]
        WS["Gateway WebSocket<br/>(Socket.io)"]
    end

    subgraph gestao [Gestão]
        WEB["Painel web<br/>(mapa em tempo real)"]
    end

    APP -->|"1. bate ponto (abre/encerra sessão)"| API
    APP -->|"2. pings de localização em lote"| API
    API -->|"grava histórico"| PG
    API -->|"atualiza e publica"| RD
    RD -->|"pub/sub"| WS
    WS -->|"posições ao vivo"| WEB
    WEB -->|"REST: carga inicial e trajetos"| API
```

### Fluxo de uma jornada

```mermaid
sequenceDiagram
    autonumber
    participant F as Funcionário
    participant A as App mobile
    participant S as Serviço de localização
    participant B as PostGIS / Redis
    participant P as Painel web

    F->>A: Bate ponto de entrada
    A->>S: POST /v1/sessions/start
    S-->>A: session_id (sessão ativa)
    loop A cada 30–60 s durante a jornada
        A->>S: POST /v1/locations (lote de pings)
        S->>S: Valida sessão ativa
        S->>B: Grava histórico, atualiza última posição, publica no canal
        B-->>P: WebSocket: posição atualizada no mapa
    end
    F->>A: Bate ponto de saída
    A->>S: POST /v1/sessions/end
    S-->>A: Sessão encerrada — app interrompe a coleta
```

## Componentes

### App mobile

Rastreamento contínuo com a tela bloqueada exige app nativo ou híbrido — PWA/navegador não sustenta coleta em segundo plano. A proposta é React Native (ou Flutter) com uma biblioteca dedicada de background geolocation (referência de mercado: Transistorsoft — `react-native-background-geolocation`, licença paga no Android).

Responsabilidades:

- Batida de ponto (entrada/saída) que abre e encerra a sessão de trabalho no backend.
- Coleta de posição a cada 30–60 s ou por deslocamento significativo, com foreground service e notificação persistente no Android e permissão "Sempre" no iOS.
- Fila offline local (SQLite): pontos são enfileirados sem rede e enviados em lote quando a conexão volta — cenário comum em campo.
- Envio de metadados junto ao ping: precisão (m), velocidade, nível de bateria e horário do dispositivo.

### Serviço de localização (backend)

Node.js com NestJS. Responsabilidades:

- Autenticação por JWT vinculado a funcionário + dispositivo.
- Gestão das sessões de trabalho (abertura na entrada, encerramento na saída).
- Ingestão de pings em lote, com validação de sessão ativa — pings fora de jornada são rejeitados.
- Persistência do histórico no PostGIS e atualização da última posição no Redis.
- Publicação de cada posição aceita em um canal (Redis pub/sub) consumido pelo gateway WebSocket.

### Armazenamento

- **PostgreSQL + PostGIS** — histórico de pontos e consultas espaciais (trajeto do dia, distância percorrida e, futuramente, geofencing). Volume estimado baixo: 50 funcionários × 1 ping/30 s × 8 h ≈ 48 mil pontos/dia. Particionamento mensal da tabela de pontos fica como evolução, se necessário.
- **Redis** — cache quente da última posição por funcionário (carga inicial do painel) e pub/sub para o tempo real.

### Painel web

SPA (React) com Leaflet + OpenStreetMap (Mapbox como alternativa paga).

- Carga inicial via REST com as últimas posições conhecidas (Redis).
- Assinatura do WebSocket para mover os marcadores em tempo real.
- Status por funcionário derivado do último ping: **em jornada**, **parado**, **sem sinal há X min**, **fora de jornada**.
- Trajeto do dia renderizado como polyline consultada no PostGIS.

## Modelo de dados (inicial)

```sql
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
```

## API (rascunho)

```
POST  /v1/sessions/start        Abre a sessão de trabalho (batida de entrada)
POST  /v1/sessions/end          Encerra a sessão (batida de saída)
POST  /v1/locations             Recebe lote de pings (exige sessão ativa)
GET   /v1/employees/active      Últimas posições para a carga inicial do painel
GET   /v1/sessions/:id/track    Trajeto da sessão (GeoJSON/polyline)
WS    /v1/stream                Canal em tempo real consumido pelo painel
```

## Privacidade e LGPD

Localização de funcionário é dado pessoal. Diretrizes do projeto:

- **Coleta restrita à jornada**: o servidor rejeita qualquer ping sem sessão ativa — a garantia não depende do app.
- **Transparência**: termo de ciência assinado pelos funcionários, com finalidade documentada (gestão de equipes externas).
- **Minimização**: coletar apenas o necessário (coordenadas, precisão, velocidade, bateria, horário).
- **Retenção definida**: proposta inicial de 90 dias para o trajeto detalhado, com descarte ou agregação após o período.

## Escopo de desenvolvimento

### Fase 1 — MVP

- Serviço de localização: autenticação, sessões, ingestão em lote com validação de jornada.
- PostGIS + Redis provisionados; última posição e pub/sub funcionando.
- App mobile mínimo: ponto de entrada/saída, coleta em segundo plano, fila offline.
- Painel: mapa com marcadores em tempo real e status por funcionário.

### Fase 2

- Trajeto do dia e histórico por funcionário/sessão.
- Relatórios: distância percorrida, tempo em deslocamento vs. parado.
- Tratamento refinado de status (sem sinal, bateria crítica).

### Fase 3

- Geofencing e alertas (entrada/saída de áreas de atuação).
- Exportações e integrações com outros sistemas internos.

## Decisões em aberto

- **Origem da batida de ponto**: nativa no app deste projeto ou integração via webhook com sistema de ponto já existente (ex.: Pontomais, Tangerino). Impacta o escopo do app e o desenho de `/v1/sessions`.
- **Framework mobile**: React Native vs. Flutter (e aquisição da licença Transistorsoft para Android).
- **Mapa do painel**: OpenStreetMap (gratuito) vs. Mapbox/Google Maps (pagos).

## Stack resumida

| Camada | Tecnologia |
| --- | --- |
| App mobile | React Native + background geolocation |
| Backend | Node.js (NestJS), JWT |
| Banco | PostgreSQL + PostGIS |
| Tempo real | Redis (pub/sub) + Socket.io |
| Painel | React + Leaflet/OpenStreetMap |
