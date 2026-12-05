# Tanda de Penales CR · Minijuego On-Chain en Stellar (Soroban)

**En una frase:** *Arrastrás y apuntás hacia 5 zonas reales del arco en una cancha 2.5D estilo Flash a 60 fps para patear 5 penales contra un portero táctico en Soroban —con 1 sola firma por tanda, auto-cobro en el 5.º penal, Modo Keylor (1.5×), Lobby de Duelos 1v1, apodos ticos, 6 logros on-chain, feed en vivo vía RPC y repetición 0.4×.*

- **Jugar en vivo (Frontend publicado · PWA instalable):** https://frarojas.github.io/penales-cr-soroban/
- **Contract ID v4 (Stellar Testnet):** `CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE`
- **Explorar e invocar en Stellar Lab:** https://lab.stellar.org/r/testnet/contract/CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE
- **Historial en Stellar Expert:** https://stellar.expert/explorer/testnet/contract/CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE
- **Token del pozo y escrow 1v1 (Native XLM SAC Testnet):** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`

---

## 1. Cómo se juega (v4)

Toda la lógica del partido —la matriz de **5 zonas del arco** (`Ángulo Izq`, `Raso Izq`, `Panenka`, `Ángulo Der`, `Raso Der`), la lectura táctica del arquero, el multiplicador **Modo Keylor (1.5×)**, el **Lobby de Duelos 1v1 abiertos**, los **apodos y 6 logros on-chain**, la autorización por llave efímera con expiración explícita por ledger y la **auto-liquidación en el 5.º penal**— vive directamente dentro del contrato inteligente `PenalesCrContract` (`contracts/penales_cr/src/`).

### Paso a paso desde el navegador
1. **Entrá y practicá al instante:** Abrí https://frarojas.github.io/penales-cr-soroban/. Desde el primer segundo podés arrastrar el balón hacia cualquiera de las **5 zonas del arco** (o usar teclas `1`–`5` / flechas + `Espacio`) en **Práctica Libre (sin wallet)** —el kit de wallets se carga de forma diferida (*lazy-load*) solo cuando hacés clic en *"Conectar Wallet"*.
2. **Elegí dificultad del arquero (`Mejenga` vs. `Keylor 1.5×`):**
   - **Mejenga (`0`):** Portero clásico con lectura táctica si repetís esquina 2 veces seguidas (52%) y atajadas por estirada al mismo palo con distinta altura (22%).
   - **Modo Keylor (`1`):** Portero `#1 NAVAS` vestido de oro con lectura táctica agresiva (70% al repetir 2 veces, 42% al repetir 1 vez, estiradas al mismo palo 34% y atajadas con la punta de los dedos) que **premia cada gol con `1.5×` puntaje** para dominar el Top 5.
3. **Conectá tu wallet en Testnet y jugá con 1 sola firma:**
   - **Libre (`0 XLM`):** Competís por puntos, logros on-chain, trofeos `5/5 Oro` y el ranking Top 5.
   - **Pozo (`1 XLM`):** Aportás `1.00 XLM` al pozo comunitario (`3 goles = 1.0×`, `4 goles = 1.5×`, `5/5 = 50% del pozo`).
   - **Duelo 1v1 (`0`, `1` o `5 XLM`) + Lobby Abierto:** Creás un reto (`create_duel`), pateás tus 5 penales sin popups y tu reto aparece al instante en el **Lobby de Duelos 1v1 Abiertos** además de generar un enlace compartible (`?duel=<id>`) con tarjeta OpenGraph. Quien acepte (`accept_duel`) iguala la apuesta y el contrato **resuelve y paga el `2×` al ganador (o reembolsa en empate exacto) automáticamente**.
4. **5 zonas de remate, Replay 0.4×, ambiente de estadio y háptica móvil:**
   - **Colocado (`0`):** Comba controlada (`Raso = 100 pts`, `Ángulo = 115 pts`, `Panenka al centro = 125 pts`).
   - **Fierrazo (`1` — arrastre >=70%):** Misil de alta velocidad (`160` pts base + `+25` por racha) con riesgo de travesaño y chance de doblar las manos del portero.
   - **Replay en cámara lenta (`0.4×`):** Tras cualquier tiro podés pulsar **"Replay 0.4×"** para revivir la curva, el vuelo alto/raso del arquero y el impacto.
   - **Audio ambiental + vibración móvil:** Murmullo suave de estadio nocturno (Web Audio) y vibración táctil (`navigator.vibrate`) en remate, gol, travesaño y atajada.
5. **Perfil con Apodo Tico + 6 Logros On-Chain + Feed en Vivo:**
   - Guardá tu apodo (`set_nickname`, 2–16 caracteres) en tu **Vitrina del Jugador** para aparecer por nombre en el **Top 5**.
   - Desbloqueá los 6 logros persistentes (`badges: u32`): **Debut Ganador**, **Invicto 5/5**, **Matagigantes** (ganar en Modo Keylor), **Sangre Fría** (gol Panenka), **Rey del 1v1** y **Cazador de Pozo**.
   - Observá la **Actividad en Cadena** en tiempo real decodificada vía `server.getEvents()` directamente desde Soroban Testnet RPC.

---

## 2. Arquitectura Soroban: TTL en 3 Capas, Session Keys, Eventos e Invariantes

| Almacenamiento | Llave (`DataKey`) | Umbral (`threshold`) | Extensión (`extend_to`) | Política y justificación técnica |
|---|---|---|---|---|
| **`temporary()`** | `DataKey::Series(player)` | `17,280` ledgers (~1 día) | `34,560` ledgers (~2 días) | Guarda la tanda activa y la `session_key` efímera con **`session_expires_ledger` explícito (+720 ledgers ≈ 1h)**. El 5.º `kick()` la elimina (`remove`), revocando la sesión al instante. |
| **`temporary()`** | `DataKey::Duel(duel_id)` | `17,280` ledgers (~1 día) | `34,560` ledgers (~2 días) | Almacena el estado de los **Duelos 1v1 asíncronos** (marca del creador, apuesta en escrow y resolución final) por ~48h sin costo de archivo permanente. |
| **`temporary()`** | `DataKey::Recap(player)` | `4,320` ledgers (~6 horas) | `17,280` ledgers (~24 horas) | Caché post-partido de los 5 tiros recién jugados (recreable desde los eventos tipados). |
| **`persistent()`** | `DataKey::Career(player)` | `518,400` ledgers (~30 días) | `2,073,600` ledgers (~120 días) | Patrimonio histórico irremplazable del jugador (`nickname`, bitmask `badges: u32`, trofeos `5/5 Oro`, goles totales, mejor puntaje y XLM ganados), 100% restaurable si se archiva. |
| **`instance()`** | `Token`, `EntryFee`, `Stats`, `Board`, `NextDuelId`, `OpenDuels` | `120,960` ledgers (~7 días) | `518,400` ledgers (~30 días) | Estado global acotado (< 3 KB) que incluye `prize_pot`, `duel_escrow` separado, el **Top 5** y el índice acotado del **Lobby de Duelos Abiertos (máx. 5)**, compartiendo un único TTL con el Wasm. |

### Seguridad e Invariante Contable
- **Invariante verificado bajo estrés (`test.rs`):** `token.balance(&contract_id) == stats.prize_pot + stats.duel_escrow` se mantiene siempre tras fondeos, partidas con pozo, abandonos, duelos 1v1, empates y cancelaciones.
- **Eventos tipados (`#[contractevent]`):** `PotSeeded`, `SeriesStarted`, `KickTaken`, `SeriesSettled`, `SeriesForfeited`, `DuelCreated`, `DuelReady`, `DuelAccepted`, `DuelResolved`, `DuelCancelled` y `NicknameUpdated`.
- **Seguridad sin custodia:** La `session_key` solo autoriza los 5 `kick()` dentro de `session_expires_ledger`; todo premio XLM va estrictamente a `player`, y `set_nickname` / `forfeit_series` / `cancel_duel` exigen siempre firma soberana de la wallet principal.

---

## 3. Verificación en Stellar Testnet (v4)

- **Contract ID:** `CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE`
- **Subida de Wasm optimizado (43.9 KB):** [`faaf567ba8d333361af777d8930be01b4ce123419e55109fef01df956cea5cc7`](https://stellar.expert/explorer/testnet/tx/faaf567ba8d333361af777d8930be01b4ce123419e55109fef01df956cea5cc7)
- **Despliegue + `__constructor` atómico:** [`dabbca5706e55af64d3d6bf6de2362c6106b88f593b35229cbef838e25ee284c`](https://stellar.expert/explorer/testnet/tx/dabbca5706e55af64d3d6bf6de2362c6106b88f593b35229cbef838e25ee284c)
- **Fondeo inicial del Pozo (`seed_pot` = 15.00 XLM):** [`de8fead1a00ac50dc0715bddfcb2684f24a7f80fd23bbccaf8eb5a8fda1b5986`](https://stellar.expert/explorer/testnet/tx/de8fead1a00ac50dc0715bddfcb2684f24a7f80fd23bbccaf8eb5a8fda1b5986)

### Comandos rápidos de prueba local

```bash
# 1. Ejecutar las 27 pruebas unitarias del contrato Soroban (5 zonas, Modo Keylor, auto-settle, PvP 1v1, lobby, apodos, logros, eventos, TTL e invariantes)
cargo test

# 2. Compilar Wasm optimizado con Stellar CLI
stellar contract build --optimize

# 3. Consultar estado global, ranking y duelos abiertos en Testnet desde CLI
stellar contract invoke \
  --id CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE \
  --network testnet \
  -- get_global_state

stellar contract invoke \
  --id CBISUZG36NJ6NHC3GNWOS3H2FACFGBHYOWOA3XRANN4YDEAPP5OGZTWE \
  --network testnet \
  -- get_open_duels

# 4. Ejecutar las pruebas unitarias del frontend (motor físico 5 zonas 60fps, límites del portero, logros y firma Ed25519) y levantar dev
cd frontend
pnpm install
pnpm test
pnpm dev
```
