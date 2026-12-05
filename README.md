# Tanda de Penales CR · Minijuego On-Chain en Stellar (Soroban)

**En una frase:** *Arrastrás y apuntás hacia 5 zonas reales del arco en una cancha 2.5D estilo Flash a 60 fps para patear 5 penales en Soroban —con 1 sola firma por tanda, auto-cobro en el 5.º penal, Modo Keylor (1.5×), **Reto Keylor 1v1 Commit-Reveal (SHA-256)** donde atajás como portero humano, **Muerte Súbita** determinística en empates 1v1, **Copas Pura Vida con Salón de la Fama**, apodos, 6 logros, póster PNG descargable y PWA offline.*

- **Jugar en vivo (PWA instalable + Práctica Offline):** https://frarojas.github.io/penales-cr-soroban/
- **Contract ID v5 (Stellar Testnet):** `CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT`
- **Explorar e invocar en Stellar Lab:** https://lab.stellar.org/r/testnet/contract/CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT
- **Historial en Stellar Expert:** https://stellar.expert/explorer/testnet/contract/CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT
- **Token del pozo y escrow 1v1 (Native XLM SAC Testnet):** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`

---

## 1. Novedades de v5 y Cómo se Juega

Toda la lógica del partido —la matriz de **5 zonas del arco**, la lectura táctica de Keylor (`1.5×`), el protocolo **Commit-Reveal SHA-256** (*¡Atajá vos como Keylor!*), la **Muerte Súbita** determinística en empates 1v1, las **Copas Pura Vida** con Salón de la Fama, apodos, 6 logros y auto-liquidación— vive en `PenalesCrContract` (`contracts/penales_cr/src/`).

### Modos de juego
1. **Práctica Libre (sin wallet · funciona 100% offline vía Service Worker):** Entrás y pateás al instante con guía visual en el primer tiro, mapa táctico de tiros previos en la red, cámara lenta automática (`0.55×`) en el 5.º penal decisivo, lluvia nocturna con audio 2 capas, murmullo de grada y modo **Atardecer en La Sabana / Noche Cerrada**.
2. **Modo Libre (`0 XLM`) y Modo Pozo (`1 XLM`) con 1 sola firma:** Llave efímera (`session_key`) con expiración por ledger, auto-cobro en el 5.º penal (`3 goles = 1.0×`, `4 goles = 1.5×`, `5/5 = 50% del pozo`) y tarjeta PNG descargable `1200×630`.
3. **Duelo 1v1 Clásico (`?duel=<id>`) + Muerte Súbita + Revancha en 1 clic:** Si ambos empatan en goles y puntaje tras 5 cobros, Soroban resuelve **Muerte Súbita determinística** (`sha256` de los 10 cobros, footprint 100% seguro) sin transacciones extra.
4. **Reto Keylor 1v1 — ¡Atajá vos! (Commit-Reveal SHA-256 · `?kduel=<id>`):**
   - El pateador sella sus 5 tiros secretos en el navegador (`SHA-256` de 26 bytes `[aim0, pow0, ..., salt(16)]`) y deposita su apuesta en escrow (`create_keeper_duel`).
   - El retador se pone los guantes de Keylor, elige sus 5 vuelos (`accept_keeper_duel`) e iguala la apuesta.
   - Al revelar (`reveal_keeper_duel`), el contrato verifica el hash SHA-256 y deriva entropía imparcial `sha256(salt || dives)`: **el pateador gana con 4+ goles; el portero humano gana atajando 2+ penales** (con protección *anti-griefing* por timeout de 24h).
5. **Copas Pura Vida (Temporadas) + Salón de la Fama:** Cada temporada dura 7 días (`120,960` ledgers). Al cerrar (`advance_season`), el #1 del Top 5 recibe el **20% del pozo** (cuando hay ≥ 5 XLM), queda inmortalizado en el **Salón de la Fama** y el ranking arranca limpio para la siguiente copa.

---

## 2. Arquitectura Soroban: TTL en 3 Capas e Invariantes

| Almacenamiento | Llave (`DataKey`) | Umbral (`threshold`) | Extensión (`extend_to`) | Política técnica |
|---|---|---|---|---|
| **`temporary()`** | `Series(player)` | `17,280` (~1 día) | `34,560` (~2 días) | Tanda activa + `session_key` efímera (`+720` ledgers ≈ 1h), eliminada al liquidar el 5.º cobro. |
| **`temporary()`** | `Duel(id)` / `KeeperDuel(id)` | `17,280` (~1 día) | `34,560` (~2 días) | Duelos 1v1 clásicos y Commit-Reveal SHA-256 (~48h TTL, plazo de revelación de 24h). |
| **`temporary()`** | `Recap(player)` | `4,320` (~6h) | `17,280` (~24h) | Caché post-partido de los 5 tiros recién jugados. |
| **`persistent()`** | `Career(player)` | `518,400` (~30 días) | `2,073,600` (~120 días) | Perfil permanente (`nickname`, `badges: u32`, trofeos `5/5`, goles, mejor puntaje y XLM ganados). |
| **`instance()`** | `Token`, `EntryFee`, `Stats`, `Board`, `Season`, `HallOfFame`, `OpenDuels`, `OpenKeeperDuels` | `120,960` (~7 días) | `518,400` (~30 días) | Estado global acotado compartiendo un único TTL con el Wasm del contrato. |

### Seguridad e Invariante Contable
- **Invariante verificado bajo estrés (`test.rs`):** `token.balance(&contract_id) == stats.prize_pot + stats.duel_escrow` tras fondeos, tandas con pozo, abandonos, duelos 1v1, Muerte Súbita, Commit-Reveal, timeouts y cierres de temporada.

---

## 3. Verificación en Stellar Testnet (v5)

- **Contract ID v5:** `CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT`
- **Subida de Wasm optimizado (63.6 KB):** [`4eebdf10f0b78c8e1df74a8a5e7491b728877ecbaf541e84c1f7cf55f09382cf`](https://stellar.expert/explorer/testnet/tx/4eebdf10f0b78c8e1df74a8a5e7491b728877ecbaf541e84c1f7cf55f09382cf)
- **Despliegue + `__constructor` atómico:** [`7c6033d9cafaabdd82524e68094815244da25359af5f286d7e90b600d9d567a0`](https://stellar.expert/explorer/testnet/tx/7c6033d9cafaabdd82524e68094815244da25359af5f286d7e90b600d9d567a0)
- **Fondeo inicial del Pozo (`seed_pot` = 15.00 XLM):** [`73031366227f2f78b2be15c33497526b4035e8da3846bb1b3cb82f736a6288a9`](https://stellar.expert/explorer/testnet/tx/73031366227f2f78b2be15c33497526b4035e8da3846bb1b3cb82f736a6288a9)

### Comandos rápidos de prueba local

```bash
# 1. Ejecutar las 31 pruebas unitarias del contrato Soroban v5
cargo test

# 2. Compilar Wasm optimizado con Stellar CLI
stellar contract build --optimize

# 3. Consultar estado global, temporada y duelos abiertos en Testnet
stellar contract invoke \
  --id CCXRGKMPKECXIE7RUJNW4QKREBGNDHKOMAU6Q23IIH7RBCLADCI26NUT \
  --network testnet \
  -- get_season_info

# 4. Ejecutar pruebas unitarias del frontend y levantar dev
cd frontend
pnpm install
pnpm test
pnpm dev
```
