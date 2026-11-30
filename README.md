# Tanda de Penales CR · Minijuego On-Chain en Stellar (Soroban)

**En una frase:** *Pateás una tanda de 5 penales eligiendo dirección (izquierda, centro o derecha) y potencia (colocado o fierrazo) contra el portero de Soroban para sumar goles, ganar trofeos permanentes y llevarte el pozo acumulado en XLM.*

- **Jugar en vivo (Frontend publicado):** https://frarojas.github.io/penales-cr-soroban/
- **Contract ID (Stellar Testnet):** `CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K`
- **Explorar e invocar en Stellar Lab:** https://lab.stellar.org/r/testnet/contract/CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K
- **Historial en Stellar Expert:** https://stellar.expert/explorer/testnet/contract/CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K
- **Token del pozo (Native XLM SAC Testnet):** `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`

---

## 1. Cómo se juega

Toda la lógica del partido, las probabilidades del portero, el conteo de racha y la liquidación de premios viven directamente dentro del contrato inteligente `PenalesCrContract` (`contracts/penales_cr/src/`).

### Paso a paso desde el navegador
1. **Abrí la cancha:** Entrá a https://frarojas.github.io/penales-cr-soroban/. Sin conectar wallet ya podés ver en vivo el pozo acumulado en XLM, el Top 5 de goleadores y el **Monitor de TTL en Vivo** leyendo directamente los ledgers de Soroban RPC.
2. **Conectá tu wallet en Testnet:** Hacé clic en **"Conectar Wallet"** (compatible con **Freighter**, **xBull**, **Albedo** y **Rabet** configuradas en red **Testnet**). Si tu cuenta es nueva o necesita saldo de prueba, usá el botón integrado **"+Friendbot"** para recibir `10,000 XLM` gratis.
3. **Elegí tu modo de juego y abrí la tanda (`start_series`):**
   - **Modo Libre (`0 XLM`):** Jugás sin entrada por puntos, trofeos `5/5` y puesto en el ranking Top 5.
   - **Modo Pozo (`1 XLM`):** Aportás `1.00 XLM` al pozo comunitario y competís por premios reales en XLM de Testnet.
4. **Pateá tus 5 penales (`kick`):** En cada tiro elegís:
   - **Zona del arco (`aim`):** `Izquierda (0)`, `Centro / Panenka (1)` o `Derecha (2)`.
   - **Estilo de disparo (`power`):**
     - **Colocado (`0`):** Seguro, nunca va al palo. Si engañás al portero anotás **100 pts** (**120 pts** si picás el balón al `Centro` estilo *Panenka*). Si el portero adivina tu mismo lado, **la ataja**.
     - **Fierrazo (`1`):** Tiro potente de alto riesgo y alta recompensa (**160 pts**). Si el portero vuela a otro lado, tenés **85% de gol** y **15% de pegar en el travesaño**. ¡Pero si el portero adivina tu esquina, aún tenés **40% de probabilidad de doblarle las manos y anotar**!
   - **Bono de racha:** Cada gol consecutivo dentro de la misma tanda suma **`+25 pts` multiplicados por tu racha previa**.
5. **Liquidá la tanda (`settle_series`):** Al completar el 5.º tiro, firmás `settle_series` para registrar tus goles y trofeos en tu carrera persistente y recibir automáticamente tu premio en XLM si jugaste por el pozo:
   - **3 goles (Bronce):** Recuperás `1.0x` tu entrada (`1.00 XLM`).
   - **4 goles (Plata):** Ganás `1.5x` tu entrada (`1.50 XLM`).
   - **5 de 5 goles (Oro Perfecto):** ¡Te llevás el **50% del pozo acumulado** (o `2.5x` tu entrada, lo que sea mayor, topeado al saldo disponible del pozo) más un trofeo `5/5 Oro` permanente!
   - **0 a 2 goles:** El portero gana la tanda y la entrada se queda engordando el pozo comunitario para el siguiente retador.

---

## 2. Cómo usamos el TTL en Soroban y por qué

En Soroban (*State Archival*), cada entrada en el ledger consume renta según su tamaño y el tiempo que permanece viva (medido en **ledgers**, a razón de ~5 segundos por ledger ≈ `17,280 ledgers/día`). Elegir el tipo equivocado encarece las transacciones o arriesga perder datos valiosos.

En **Tanda de Penales CR** separamos deliberadamente el estado en los **tres tipos nativos de almacenamiento de Soroban** (`temporary()`, `persistent()` e `instance()`), asignando a cada dato exactamente el ciclo de vida que necesita:

| Almacenamiento | Llave (`DataKey`) | Umbral (`threshold`) | Extensión (`extend_to`) | Por qué elegimos este nivel y esta política de TTL |
|---|---|---|---|---|
| **`temporary()`** | `DataKey::Series(player)` *(Tanda activa en cancha)* | `17,280` ledgers (~1 día) | `34,560` ledgers (~2 días) | **Estado efímero de sesión:** Una tanda a medio patear solo importa mientras la persona está jugando. Cada llamada a `kick()` ejecuta `temporary().extend_ttl(...)` (*"mientras sigás pateando, el árbitro mantiene abierta la cancha"*). Al ejecutar `settle_series()` o `forfeit_series()` la borramos de inmediato (`remove`), y si alguien cierra el navegador y abandona la partida, **expira y se elimina permanentemente del ledger sin costo de archivo ni basura huérfana**. |
| **`temporary()`** | `DataKey::Recap(player)` *(Repetición de los 5 tiros)* | `4,320` ledgers (~6 horas) | `17,280` ledgers (~24 horas) | **Caché post-partido recreable:** Guardar el detalle tiro por tiro (`aim`, `keeper_dive`, `outcome`) sirve para revisar o mostrar tu último resultado hoy, pero ya quedó emitido en eventos (`KickTaken`, `SeriesSettled`). Guardarlo en `temporary()` por 24 horas ahorra renta permanente siguiendo la recomendación oficial de *State Archival*. |
| **`persistent()`** | `DataKey::Career(player)` *(Trofeos e historial)* | `518,400` ledgers (~30 días) | `2,073,600` ledgers (~120 días) | **Patrimonio irremplazable del jugador:** Los goles históricos, mejor puntaje, trofeos `5/5 Oro` y XLM ganados no pueden recalcularse si se borran. En `persistent()`, si un jugador deja de entrar por meses y la entrada vence, **no se destruye: se archiva y es 100% restaurable** (`RestoreFootprintOp`). Además, cada vez que un jugador liquida una tanda (`settle_series`), él mismo extiende su propio registro a 120 días si le quedaban menos de 30 (*los usuarios activos mantienen vivo su propio estado*). |
| **`instance()`** | `Token`, `EntryFee`, `Stats`, `Board` *(Config, Pozo y Top 5)* | `120,960` ledgers (~7 días) | `518,400` ledgers (~30 días) | **Estado global acotado (< 2 KB):** Al acotar la tabla de líderes estrictamente al **Top 5**, todo el estado global cabe holgadamente debajo del límite de 64 KB de `instance()` y **comparte un único TTL con la instancia Wasm del contrato**. Una sola llamada `instance().extend_ttl(...)` en las jugadas mantiene vivo el contrato, el pozo y el ranking para toda la comunidad. Cuando faltan más de 7 días, `extend_ttl` actúa como *no-op* gratuito para no cobrar renta innecesaria. |

### Huella Determinista (`simulateTransaction`) + Anti-Trampa con `env.prng()`
En Soroban toda transacción pasa primero por `simulateTransaction` para registrar su huella (*Read-Write Footprint*). Si `kick()` intentara transferir tokens XLM condicionalmente en la misma transacción en que lanza `env.prng()`, un avance de ledger entre simulación y ejecución cambiaría el resultado aleatorio y rompería la huella simulada del contrato SAC de XLM (o permitiría abortar simulaciones perdedoras).

Por eso separamos `kick()` (que **siempre lee y escribe exactamente las mismas dos entradas**: `Temporary::Series(player)` e `Instance`, sin importar si fue gol, palo o atajada) de `settle_series()` (que se ejecuta cuando los 5 tiros ya son definitivos en cadena y transfiere el premio XLM con una huella 100% determinista).

### Monitor de TTL en Vivo en el Frontend
En [`frontend/src/lib/ttlInspector.ts`](./frontend/src/lib/ttlInspector.ts), la interfaz construye las llaves XDR reales de `ContractInstance`, `Persistent(Career)`, `Temporary(Series)` y `Temporary(Recap)`, consulta `getLedgerEntries` / `getContractData` en `soroban-testnet.stellar.org` y muestra en vivo el `liveUntilLedgerSeq` y los ledgers restantes de cada capa mientras jugás.

---

## 3. Verificación en Stellar Testnet

- **Contract ID:** `CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K`
- **Subida de Wasm optimizado (16.2 KB):** [`32224d501e5a13bd99260f648abe12f11078d53b25ce5feda91065ee3cb9294c`](https://stellar.expert/explorer/testnet/tx/32224d501e5a13bd99260f648abe12f11078d53b25ce5feda91065ee3cb9294c)
- **Despliegue + `__constructor` atómico:** [`339fe70ce541b1a0c48ffab568bb1f4626b9cf602a3373654b4105414d4c587f`](https://stellar.expert/explorer/testnet/tx/339fe70ce541b1a0c48ffab568bb1f4626b9cf602a3373654b4105414d4c587f)
- **Fondeo inicial del Pozo (`seed_pot` = 15.00 XLM):** [`1c384a0164022e5e4e8943b51777a754453c6b6dc5862e944eac395e5d649450`](https://stellar.expert/explorer/testnet/tx/1c384a0164022e5e4e8943b51777a754453c6b6dc5862e944eac395e5d649450)
- **Liquidación de tanda verificada en vivo (`settle_series`):** [`0aacb076faed35656b43fb8c7c80abb7a4355b9b2c90a43215d375338b11d5fd`](https://stellar.expert/explorer/testnet/tx/0aacb076faed35656b43fb8c7c80abb7a4355b9b2c90a43215d375338b11d5fd)

### Comandos rápidos de prueba local

```bash
# 1. Ejecutar pruebas unitarias del contrato y pruebas de TTL por ledgers
cargo test

# 2. Compilar Wasm optimizado con Stellar CLI
stellar contract build

# 3. Consultar estado global y ranking en Testnet desde CLI
stellar contract invoke \
  --id CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K \
  --network testnet \
  -- get_global_state

stellar contract invoke \
  --id CAYMOYZS6T77QCHFB7XZUUVGMTSGTQBBMPBDDILG3DTMGSUBRPX27E5K \
  --network testnet \
  -- get_leaderboard

# 4. Levantar el frontend en local
cd frontend
pnpm install
pnpm dev
```
