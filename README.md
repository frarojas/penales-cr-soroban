# Tanda de Penales CR · Minijuego On-Chain en Stellar (Soroban)

**En una frase:** *Arrastrás y apuntás desde el balón en una cancha 2.5D estilo Flash para patear 5 penales contra el portero de Soroban con una sola firma por tanda, sumar trofeos permanentes y ganar el pozo acumulado en XLM.*

- **Jugar en vivo (Frontend publicado):** https://frarojas.github.io/penales-cr-soroban/
- **Contract ID (Stellar Testnet):** `CATJ4XE7DBNW6WO7R73EV5NP25X2DCMFW3VLDUCPXKXYM7ZLIZQ67HTC`
- **Explorar e invocar en Stellar Lab:** https://lab.stellar.org/r/testnet/contract/CATJ4XE7DBNW6WO7R73EV5NP25X2DCMFW3VLDUCPXKXYM7ZLIZQ67HTC
- **Historial en Stellar Expert:** https://stellar.expert/explorer/testnet/contract/CATJ4XE7DBNW6WO7R73EV5NP25X2DCMFW3VLDUCPXKXYM7ZLIZQ67HTC
- **Token del pozo (Native XLM SAC Testnet):** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`

---

## 1. Cómo se juega

Toda la lógica del partido, las probabilidades del portero, el conteo de racha, la autorización por llave efímera y la liquidación de premios viven directamente dentro del contrato inteligente `PenalesCrContract` (`contracts/penales_cr/src/`).

### Paso a paso desde el navegador
1. **Entrá y practicá al instante:** Abrí https://frarojas.github.io/penales-cr-soroban/. Desde el primer segundo podés presionar el balón y **arrastrar hacia el arco** en **Calentamiento (sin wallet)** para sentir la curva de tiro, la potencia y los efectos de sonido de estadio.
2. **Conectá tu wallet en Testnet:** Hacé clic en **"Conectar Wallet"** (compatible con **Freighter**, **xBull**, **Albedo** y **Rabet** en **Testnet**). Si tu cuenta es nueva, usá el botón integrado **"+Recargar"** (Friendbot) para recibir `10,000 XLM` de prueba gratis.
3. **Abrí una tanda oficial con 1 sola firma (`start_series`):**
   - **Oficial Libre (`0 XLM`):** Jugás sin entrada por puntos, trofeos `5/5 Oro` y puesto en el ranking Top 5.
   - **Por el Pozo (`1 XLM`):** Aportás `1.00 XLM` al pozo comunitario y competís por premios reales en XLM de Testnet.
   - **Juego fluido sin popups (Llave de Sesión Efímera):** Tu wallet firma **una sola vez** al abrir la tanda y delega la ejecución de los 5 tiros + liquidación a una `session_key` efímera almacenada dentro de `Temporary::Series(player)`. Así pateás los 5 penales seguidos sin interrupciones de la extensión.
4. **Arrastrá, apuntá y soltá (`kick`):**
   - **Dirección (`aim`):** Arrastrá hacia `Izquierda (0)`, `Centro / Panenka (1)` o `Derecha (2)` (también disponible por teclado con `1`, `2`, `3`, `Q`/`W` y `Espacio`).
   - **Estilo de disparo (`power`):**
     - **Colocado (`0` — arrastre corto/medio):** Tiro con comba que nunca va al palo. Si engañás al portero anotás **100 pts** (**120 pts** si la picás al centro estilo *Panenka*). Si el portero adivina tu lado, **la ataja**.
     - **Fierrazo (`1` — estirar alto al ángulo >=70%):** Disparo potente de alto riesgo y recompensa (**160 pts**). Con arco abierto tenés **85% de gol** y **15% de travesaño**; si el portero adivina tu esquina, aún tenés **40% de probabilidad de doblarle las manos y anotar**.
   - **Bono de racha:** Cada gol consecutivo suma **`+25 pts` × tu racha previa**.
5. **Liquidá la tanda y cobrá (`settle_series`):** Al terminar el 5.º tiro, un clic liquida la tanda sin popup adicional, revoca atómicamente la llave de sesión temporal, graba tu carrera en `Persistent::Career` y deposita el premio directamente en **tu wallet principal**:
   - **3 goles (Bronce):** Recuperás `1.0x` tu entrada (`1.00 XLM`).
   - **4 goles (Plata):** Ganás `1.5x` tu entrada (`1.50 XLM`).
   - **5/5 goles (Oro Perfecto):** Te llevás el **50% del pozo acumulado** (o `2.5x`, topeado al saldo disponible del pozo) más un trofeo `5/5 Oro` permanente.
   - **0 a 2 goles:** El portero gana y la entrada engorda el pozo comunitario.

---

## 2. Cómo usamos el TTL en Soroban y por qué

En Soroban (*State Archival*), cada entrada en el ledger consume renta según su tamaño y el tiempo que permanece viva (~5 segundos por ledger ≈ `17,280 ledgers/día`). En **Tanda de Penales CR** separamos deliberadamente el estado en los **tres tipos nativos de almacenamiento de Soroban** (`temporary()`, `persistent()` e `instance()`):

| Almacenamiento | Llave (`DataKey`) | Umbral (`threshold`) | Extensión (`extend_to`) | Por qué elegimos este nivel y esta política de TTL |
|---|---|---|---|---|
| **`temporary()`** | `DataKey::Series(player)` *(Tanda activa + `session_key` efímera)* | `17,280` ledgers (~1 día) | `34,560` ledgers (~2 días) | **Sesión y seguridad autolimpiables:** Guarda tanto el marcador en curso como la llave efímera que permite patear sin popups. Cada `kick()` extiende su TTL (*"mientras sigás pateando, la cancha sigue abierta"*). Al ejecutar `settle_series()` o `forfeit_series()` se elimina (`remove`), revocando la llave de sesión al instante. Si alguien abandona el navegador, **tanto la tanda como la llave de sesión expiran y desaparecen del ledger automáticamente sin costo de archivo ni transacción de revocación**. |
| **`temporary()`** | `DataKey::Recap(player)` *(Repetición de los 5 tiros)* | `4,320` ledgers (~6 horas) | `17,280` ledgers (~24 horas) | **Caché post-partido recreable:** El detalle tiro por tiro sirve para mostrar tu última tanda hoy, pero ya quedó emitido en eventos (`KickTaken`, `SeriesSettled`). Guardarlo en `temporary()` por 24 horas ahorra renta permanente. |
| **`persistent()`** | `DataKey::Career(player)` *(Trofeos e historial)* | `518,400` ledgers (~30 días) | `2,073,600` ledgers (~120 días) | **Patrimonio irremplazable del jugador:** Goles históricos, mejor puntaje, trofeos `5/5 Oro` y XLM ganados no se destruyen al vencer: en `persistent()` se archivan y son 100% restaurables (`RestoreFootprintOp`). Cada `settle_series()` renueva el registro del jugador activo a 120 días. |
| **`instance()`** | `Token`, `EntryFee`, `Stats`, `Board` *(Config, Pozo y Top 5)* | `120,960` ledgers (~7 días) | `518,400` ledgers (~30 días) | **Estado global acotado (< 2 KB):** Al acotar el ranking estrictamente al **Top 5**, todo el estado global comparte un único TTL económico con el Wasm del contrato. Cuando faltan más de 7 días, `extend_ttl` es un *no-op* gratuito. |

### Huella Determinista (`simulateTransaction`) + Seguridad de Llave Efímera
- **Huella determinista:** Separamos `start_series` (pago de entrada + delegación), `kick` (siempre lee/escribe exactamente `Temporary::Series(player)` e `Instance`, evitando fallos de huella por transferencias condicionales tras `env.prng()`), y `settle_series` (paga el premio XLM con los 5 tiros ya definitivos en cadena).
- **Seguridad sin custodia:** La `session_key` delegada en `Temporary::Series` solo puede patear los 5 tiros de esa partida y ejecutar `settle_series`, donde **todos los premios XLM y trofeos van estrictamente a `player`** (nunca a `session_key`). Además, `forfeit_series` siempre exige firma soberana de `player`.

### Monitor de TTL en Vivo en el Frontend
En [`frontend/src/lib/ttlInspector.ts`](./frontend/src/lib/ttlInspector.ts), el cajón desplegable **"Inspector Soroban en Vivo"** consulta `getLedgerEntries` y `getContractData` en `soroban-testnet.stellar.org` y muestra en tiempo real el `liveUntilLedgerSeq` y los ledgers restantes de cada capa.

---

## 3. Verificación en Stellar Testnet

- **Contract ID:** `CATJ4XE7DBNW6WO7R73EV5NP25X2DCMFW3VLDUCPXKXYM7ZLIZQ67HTC`
- **Subida de Wasm optimizado (24.3 KB):** [`19f58fd2a87352eaff76ae720dcbdbd163a03d0a019943382e38af577653596d`](https://stellar.expert/explorer/testnet/tx/19f58fd2a87352eaff76ae720dcbdbd163a03d0a019943382e38af577653596d)
- **Despliegue + `__constructor` atómico:** [`2574e5e279c60201a492066698752e90964f1587d0f0d4cb65fd44d72c4d3c0e`](https://stellar.expert/explorer/testnet/tx/2574e5e279c60201a492066698752e90964f1587d0f0d4cb65fd44d72c4d3c0e)
- **Fondeo inicial del Pozo (`seed_pot` = 15.00 XLM):** [`5c70827bc082f35e8b159a9f2e66d970fbf9d5c7c0dc4d2ebfdc634b15909aa3`](https://stellar.expert/explorer/testnet/tx/5c70827bc082f35e8b159a9f2e66d970fbf9d5c7c0dc4d2ebfdc634b15909aa3)

### Comandos rápidos de prueba local

```bash
# 1. Ejecutar las 6 pruebas unitarias (física, pozo, TTL y delegación session_key)
cargo test

# 2. Compilar Wasm optimizado con Stellar CLI
stellar contract build --optimize

# 3. Consultar estado global y ranking en Testnet desde CLI
stellar contract invoke \
  --id CATJ4XE7DBNW6WO7R73EV5NP25X2DCMFW3VLDUCPXKXYM7ZLIZQ67HTC \
  --network testnet \
  -- get_global_state

stellar contract invoke \
  --id CATJ4XE7DBNW6WO7R73EV5NP25X2DCMFW3VLDUCPXKXYM7ZLIZQ67HTC \
  --network testnet \
  -- get_leaderboard

# 4. Levantar el frontend en local
cd frontend
pnpm install
pnpm dev
```
