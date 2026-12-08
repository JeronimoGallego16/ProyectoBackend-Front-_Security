# ProyectoBackend-Front-_Security

Aplicación web para administrar las funciones de seguridad de la plataforma.
Este repositorio contiene el frontend en Angular; el backend de seguridad y
otros microservicios se mantienen en proyectos independientes.

> El proyecto está en desarrollo. Esta documentación describe la estructura
> actual y se ampliará a medida que se integren nuevos microservicios y
> funcionalidades.

## Funcionalidades actuales

El frontend ofrece una interfaz para:

- Administrar usuarios.
- Crear y consultar roles y permisos.
- Asignar roles a usuarios y permisos a roles.
- Administrar perfiles y consultar el perfil propio.
- Iniciar sesión y configurar el
  perfil inicial.
- Restringir las secciones administrativas según el acceso del usuario.

La aplicación se comunica con el backend de seguridad, que expone la API para
usuarios, autenticación, perfiles, roles y permisos. El servicio de
notificaciones complementa algunos flujos, como el envío de correos y la
verificación en dos pasos.

## Tecnologías

- **Frontend:** Angular, TypeScript y Tailwind CSS.
- **Backend de seguridad:** Java 17, Spring Boot y Maven.
- **Microservicio de notificaciones:** Python, FastAPI y Uvicorn.
- **Base de datos:** MySQL para el backend de seguridad.

## Estructura del proyecto

```text
ProyectoBackend-Front-_Security/
├── src/
│   └── app/
│       ├── components/   # Componentes reutilizables
│       ├── layouts/      # Estructuras visuales de la aplicación
│       ├── models/       # Modelos y DTOs del frontend
│       ├── pages/        # Páginas y funcionalidades
│       └── services/     # Comunicación con la API y lógica compartida
├── iniciar-servicios.bat # Inicio local de los tres servicios en Windows
├── package.json
└── README.md
```

Los servicios independientes se esperan, para el inicio local descrito abajo,
en carpetas hermanas de este repositorio:

```text
Proyecto/
├── ProyectoBackend-Front-_Security/
├── backEndProyecto1/          # Backend Spring Boot de seguridad
└── Backend_ms_notificaciones/ # Microservicio FastAPI de notificaciones
```

Esta organización puede cambiar conforme se incorporen los siguientes
microservicios.

## Requisitos para desarrollo local

- Node.js y npm.
- Java 17.
- Python con las dependencias del microservicio de notificaciones instaladas.
- MySQL configurado para el backend de seguridad.

Configura las variables y credenciales requeridas por cada servicio en tu
entorno local. No guardes contraseñas, tokens ni credenciales en el repositorio.
El frontend usa `src/environment/environment.ts` para la configuración local;
ajusta `apiUrl` si el backend de seguridad no está disponible en
`http://localhost:8181` y `bussinesApiUrl` si el microservicio de negocio no
está disponible en `http://localhost:3000`.

El registro público requiere elegir entre Fan y Player. Para Player se
solicitan apellido, fecha de nacimiento, género e identificación. En el primer
acceso con OAuth se solicitan esos datos únicamente si la cuenta aún no existe
en seguridad; los accesos posteriores conservan el flujo habitual. Este proceso
requiere una versión de `ms_security` que admita `profileType` y `player`, y
la integración de perfiles de negocio configurada en los servicios backend.
En **My profile**, cada usuario autenticado puede consultar sus perfiles de
Fan y Player y agregar el que le falte. Para registrar un jugador después del
alta se solicitan sus seis datos, incluidos nombre y correo; el correo se
precarga desde la sesión y el nombre se precarga si la sesión lo proporciona.
El usuario CONSULTOR necesita los permisos `GET` y `POST` para
`/api/fans/me` y `/api/players/me` en `ms_security`; reinicia seguridad con
el seeder habilitado para aplicar esos permisos.

El script de inicio configura Firebase para el backend con el proyecto
`oauthbackend-28668` y espera el archivo
`firebase-credentials.json` en la carpeta superior que contiene los tres
proyectos. Si usas otro proyecto de Firebase, actualiza `FIREBASE_PROJECT_ID`
en `iniciar-servicios.bat`. Mantén el archivo de credenciales fuera del
repositorio.

## Iniciar todos los servicios en Windows

Con las carpetas ubicadas como en la estructura anterior y los requisitos
instalados, ejecuta `iniciar-servicios.bat` desde este repositorio. El script
abre una ventana independiente para cada servicio:

| Servicio | URL local | URL pública |
| --- | --- | --- |
| Frontend Angular | `http://localhost:4200` | — |
| Backend de seguridad | `http://localhost:8181` | — |
| Backend de negocio | `http://localhost:3000` | ngrok (ver ventana de ngrok) |
| Notificaciones | `http://localhost:8000` | — |

En cada inicio, el script genera un secreto aleatorio y lo proporciona a
seguridad como `BUSINESS_SERVICE_TOKEN` y a negocio como
`INTERNAL_SERVICE_TOKEN`. No lo guarda en archivos. Ambos backends deben
iniciarse desde el mismo script para compartirlo.

**Requisito adicional:** ngrok debe estar instalado y disponible en PATH.
Descárgalo desde [https://ngrok.com/download](https://ngrok.com/download).

El script automáticamente:
1. Verifica que ngrok esté disponible en PATH.
2. Inicia ngrok en una ventana independiente para exponer el backend de negocio
   en el puerto `3000`.
3. Ve a la ventana de ngrok para obtener la URL pública que puedes compartir
   con clientes externos.

Para detener un servicio, cierra su ventana de terminal. El script no instala
dependencias ni inicia MySQL; esos pasos deben completarse previamente.

## Iniciar servicios por separado

### Frontend

Desde la raíz de este repositorio:

```bash
npm install
npm start
```

### Backend de seguridad

Desde la carpeta `backEndProyecto1`:

```bat
mvnw.cmd spring-boot:run
```

Verifica que MySQL esté iniciado y que la configuración local del backend
contenga los datos de conexión necesarios.

### Microservicio de notificaciones

Desde la carpeta `Backend_ms_notificaciones`:

```bash
python -m pip install -r requeriments.txt
python -m uvicorn main:app --reload
```

El servicio puede requerir configuración y credenciales de Gmail para enviar
correos. Consulta el README de ese microservicio para conocer sus variables de
entorno y requisitos.

## Pruebas y compilación del frontend

Desde la raíz del repositorio:

```bash
npm test
npm run build
```

## Próximas entregas

La solución está organizada como una aplicación distribuida en microservicios.
Al agregar un nuevo servicio, se actualizará este README con su responsabilidad,
tecnologías, requisitos, configuración, dependencias e instrucciones de
ejecución.

## Exponer servicios públicamente con ngrok

El script `iniciar-servicios.bat` incluye ngrok para exponer el backend de
negocio públicamente. Después de ejecutar el script:

1. Busca la ventana de ngrok que se abrirá automáticamente.
2. Verás una URL pública similar a:
   ```
   https://1a2b3c4d-5e6f.ngrok-free.app → http://localhost:3000
   ```
3. Usa esta URL en lugar de `http://localhost:3000` para acceder desde
   dispositivos externos o en producción.

**Autenticación ngrok (opcional pero recomendado):**

Para obtener una URL permanente y mejor seguridad, autentica ngrok con tu
cuenta:

```bash
ngrok config add-authtoken YOUR_AUTH_TOKEN
```

Obtén tu token en [https://dashboard.ngrok.com](https://dashboard.ngrok.com).

Luego, usa el comando:
```bash
ngrok http 3000
```

Si prefieres no usar ngrok, elimina la línea correspondiente en
`iniciar-servicios.bat`.