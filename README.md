# Tanda de Penales CR · Minijuego On-Chain en Stellar (Soroban)

**En una frase:** *Arrastrás y apuntás desde el balón en una cancha 2.5D estilo Flash a 60 fps para patear 5 penales contra un portero táctico en Soroban —con 1 sola firma por tanda, auto-cobro en el 5.º penal, Modo Keylor (1.5×), Duelos 1v1 con enlace compartible y repetición en cámara lenta 0.4×.*

- **Jugar en vivo (Frontend publicado):** https://frarojas.github.io/penales-cr-soroban/
- **Contract ID v3 (Stellar Testnet):** `CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU`
- **Explorar e invocar en Stellar Lab:** https://lab.stellar.org/r/testnet/contract/CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU
- **Historial en Stellar Expert:** https://stellar.expert/explorer/testnet/contract/CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU
- **Token del pozo y escrow 1v1 (Native XLM SAC Testnet):** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`

---

## 1. Cómo se juega

Toda la lógica del partido, la lectura táctica del arquero, el multiplicador **Modo Keylor (1.5×)**, los **Duelos 1v1 asíncronos**, la autorización por llave efímera con expiración explícita por ledger y la **auto-liquidación en el 5.º penal** viven directamente dentro del contrato inteligente `PenalesCrContract` (`contracts/penales_cr/src/`).

### Paso a paso desde el navegador
1. **Entrá y practicá al instante:** Abrí https://frarojas.github.io/penales-cr-soroban/. Desde el primer segundo podés arrastrar el balón hacia el arco en **Práctica Libre (sin wallet)** —el kit de wallets se carga de forma diferida (*lazy-load*) solo cuando hacés clic en *"Conectar Wallet"*.
2. **Elegí dificultad del arquero (`Mejenga` vs. `Keylor 1.5×`):**
   - **Mejenga (`0`):** Portero clásico que además aprende si repetís la misma esquina 2 veces seguidas (52% de lectura).
   - **Modo Keylor (`1`):** Portero vestido de oro con lectura táctica agresiva (70% si repetís esquina 2 veces, 46% al repetir 1 vez, atajadas con la punta de los dedos) que **premia cada gol con `1.5×` puntaje** para dominar el Top 5.
3. **Conectá tu wallet en Testnet y jugá con 1 sola firma:**
   - **Libre (`0 XLM`):** Competís por puntos, trofeos `5/5 Oro` y el ranking Top 5.
   - **Pozo (`1 XLM`):** Aportás `1.00 XLM` al pozo comunitario (`3 goles = 1.0×`, `4 goles = 1.5×`, `5/5 = 50% del pozo`).
   - **Duelo 1v1 (`0`, `1` o `5 XLM`):** Creás un reto (`create_duel`), pateás tus 5 penales sin popups y compartís el enlace (`?duel=<id>`). Tu amigo abre el link, acepta (`accept_duel`) igualando la apuesta y al patear su 5.º penal el contrato **resuelve y paga el `2×` al ganador (o reembolsa en empate exacto) automáticamente**.
4. **Arrastrá, pateá y mirá la repetición 0.4×:**
   - **Colocado (`0`):** Comba controlada hacia la esquina o *Panenka* al centro (`100` / `120` pts base).
   - **Fierrazo (`1` — arrastre >=70%):** Misil al ángulo (`160` pts base + `+25` por racha) con riesgo de travesaño y chance de doblar las manos del portero.
   - **Replay en cámara lenta (`0.4×`):** Tras cualquier tiro podés pulsar **"Replay 0.4×"** para revivir la curva, el vuelo del arquero y el impacto en cámara lenta.
5. **Auto-liquidación en el 5.º penal + Tarjeta Wordle:**
   - El 5.º `kick()` liquida atómicamente la tanda (sin clic extra), revoca la `session_key`, acredita el premio XLM directo a tu wallet principal y abre la tarjeta de resumen con botón **"Compartir resultado"** (`⚽⚽🧤🪵⚽`).

---

## 2. Arquitectura Soroban: TTL en 3 Capas, Session Keys, Eventos e Invariantes

| Almacenamiento | Llave (`DataKey`) | Umbral (`threshold`) | Extensión (`extend_to`) | Política y justificación técnica |
|---|---|---|---|---|
| **`temporary()`** | `DataKey::Series(player)` | `17,280` ledgers (~1 día) | `34,560` ledgers (~2 días) | Guarda la tanda activa y la `session_key` efímera con **`session_expires_ledger` explícito (+720 ledgers ≈ 1h)**. El 5.º `kick()` la elimina (`remove`), revocando la sesión al instante. |
| **`temporary()`** | `DataKey::Duel(duel_id)` | `17,280` ledgers (~1 día) | `34,560` ledgers (~2 días) | Almacena el estado de los **Duelos 1v1 asíncronos** (marca del creador, apuesta en escrow y resolución final) por ~48h sin costo de archivo permanente. |
| **`temporary()`** | `DataKey::Recap(player)` | `4,320` ledgers (~6 horas) | `17,280` ledgers (~24 horas) | Caché post-partido de los 5 tiros recién jugados (recreable desde los eventos tipados). |
| **`persistent()`** | `DataKey::Career(player)` | `518,400` ledgers (~30 días) | `2,073,600` ledgers (~120 días) | Patrimonio histórico irremplazable del jugador (trofeos `5/5 Oro`, goles totales, mejor puntaje y XLM ganados), 100% restaurable si se archiva. |
| **`instance()`** | `Token`, `EntryFee`, `Stats`, `Board`, `NextDuelId` | `120,960` ledgers (~7 días) | `518,400` ledgers (~30 días) | Estado global acotado (< 2 KB) que incluye `prize_pot`, `duel_escrow` separado y el **Top 5**, compartiendo un único TTL con el Wasm. |

### Seguridad e Invariante Contable
- **Invariante verificado bajo estrés (`test.rs`):** `token.balance(&contract_id) == stats.prize_pot + stats.duel_escrow` se mantiene siempre tras fondeos, partidas con pozo, abandonos, duelos 1v1, empates y cancelaciones.
- **Eventos tipados (`#[contractevent]`):** `PotSeeded`, `SeriesStarted`, `KickTaken`, `SeriesSettled`, `SeriesForfeited`, `DuelCreated`, `DuelReady`, `DuelAccepted`, `DuelResolved` y `DuelCancelled`.
- **Seguridad sin custodia:** La `session_key` solo autoriza los 5 `kick()` dentro de `session_expires_ledger`; todo premio XLM va estrictamente a `player`, y `forfeit_series` / `cancel_duel` exigen siempre firma soberana de la wallet principal.

---

## 3. Verificación en Stellar Testnet (v3)

- **Contract ID:** `CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU`
- **Subida de Wasm optimizado (39.1 KB):** [`ff3329e6df3646fbeb66b5358621523407cf3fb99a7fb1329ffce94c9a9f156e`](https://stellar.expert/explorer/testnet/tx/ff3329e6df3646fbeb66b5358621523407cf3fb99a7fb1329ffce94c9a9f156e)
- **Despliegue + `__constructor` atómico:** [`7c55f0df0fb3d0522a88830112ffafe9bc720278c207976ca3a4d10c06e3f4a7`](https://stellar.expert/explorer/testnet/tx/7c55f0df0fb3d0522a88830112ffafe9bc720278c207976ca3a4d10c06e3f4a7)
- **Fondeo inicial del Pozo (`seed_pot` = 15.00 XLM):** [`ab4c72419ba18bdad03c8f228a6399811969316dfdc011696331cc39bff82a7a`](https://stellar.expert/explorer/testnet/tx/ab4c72419ba18bdad03c8f228a6399811969316dfdc011696331cc39bff82a7a)

### Comandos rápidos de prueba local

```bash
# 1. Ejecutar las 24 pruebas unitarias del contrato Soroban (física, Modo Keylor, auto-settle, PvP 1v1, eventos, TTL e invariantes)
cargo test

# 2. Compilar Wasm optimizado con Stellar CLI
stellar contract build --optimize

# 3. Consultar estado global y ranking en Testnet desde CLI
stellar contract invoke \
  --id CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU \
  --network testnet \
  -- get_global_state

stellar contract invoke \
  --id CD23FE7UY4IPCTZCW3NBCAEZZX3UOCBZIFHSHUEUX73EXLLWB7DKNAOU \
  --network testnet \
  -- get_leaderboard

# 4. Ejecutar las 14 pruebas unitarias del frontend (motor físico 60fps, límites del portero y firma Ed25519) y levantar dev
cd frontend
pnpm install
pnpm test
pnpm dev
```
