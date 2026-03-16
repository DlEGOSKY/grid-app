# GRID App — Setup Supabase

## Pasos para activar el backend real

### 1. Crear proyecto en Supabase
1. Ve a https://supabase.com y crea una cuenta gratis
2. Crea un nuevo proyecto (elige la región más cercana a tus usuarios)
3. Espera ~2 minutos a que el proyecto se inicialice

### 2. Crear las tablas (schema)
1. En el dashboard de Supabase → **SQL Editor** → **New query**
2. Pega el contenido de `/supabase/schema.sql`
3. Haz clic en **Run** (▶)
4. Deberías ver "Success. No rows returned."

### 3. Configurar las credenciales en la app
1. En Supabase → **Project Settings** → **API**
2. Copia:
   - **Project URL** → ej. `https://abcdefgh.supabase.co`
   - **anon public** key → cadena larga que empieza con `eyJ...`
3. Abre `/js/data/supabase.js` y reemplaza:
   ```js
   const SUPABASE_URL  = 'https://TU_PROYECTO.supabase.co';
   const SUPABASE_ANON = 'TU_ANON_KEY_AQUI';
   ```

### 4. Arrancar la app
```bash
# Instalar dependencias (servidor de desarrollo)
npm install

# Iniciar servidor en localhost:3000
npm start
```

---

## Lo que hace cada parte

| Archivo | Función |
|---|---|
| `js/data/supabase.js` | Cliente Supabase singleton |
| `js/data/auth.js` | Registro, login, logout, perfil |
| `js/net/peer.js` | Multijugador via Supabase Realtime Broadcast |
| `js/screens/auth.js` | Pantalla de login/registro |
| `supabase/schema.sql` | Tablas, RLS y triggers |

## Arquitectura del multijugador

Usando **Supabase Realtime Broadcast** — sin servidores propios:

```
HOST crea sala → canal `grid:{codigo}`
GUEST entra    → mismo canal
Mensajes de juego → broadcast en tiempo real
Presencia        → detectar desconexiones
```

Los canales se destruyen automáticamente cuando todos los clientes se van.
No hay costos adicionales — el plan gratuito de Supabase incluye 200 conexiones simultáneas.

## Plan gratuito de Supabase incluye:
- 50,000 usuarios registrados
- 500 MB de base de datos
- 2 GB de transferencia / mes
- 200 conexiones Realtime simultáneas
- Autenticación incluida

Más que suficiente para empezar.
