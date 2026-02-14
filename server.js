const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs/promises');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const { MercadoPagoConfig, Preference } = require('mercadopago');
const books = require('./data/books');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const usersFile = path.join(__dirname, 'data', 'users.json');
const bannerVideoPath = process.env.BANNER_VIDEO_PATH || '/video/grok-video-65051bf1-f387-489d-bdb0-433cc69e36a2.mp4';
const whatsappNumber = process.env.WHATSAPP_NUMBER || '5491100000000';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use((req, res, next) => {
  res.locals.bannerVideoPath = bannerVideoPath;
  next();
});
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'cambia-esta-clave',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 6 }
  })
);

const categoryOrder = ['terror', 'fantasia', 'documental', 'historia', 'otros'];

function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  next();
}

async function readUsers() {
  try {
    const raw = await fs.readFile(usersFile, 'utf8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeUsers(users) {
  await fs.writeFile(usersFile, JSON.stringify(users, null, 2), 'utf8');
}

function groupBooksByCategory() {
  const grouped = {};
  for (const category of categoryOrder) {
    grouped[category] = books.filter((book) => book.category === category);
  }
  return grouped;
}

app.get('/', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  return res.redirect('/tienda');
});

app.get('/register', (req, res) => {
  if (req.session.user) return res.redirect('/tienda');
  return res.render('register', { error: null });
});

app.post('/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password || password.length < 6) {
    return res.status(400).render('register', { error: 'Email y contraseña (mínimo 6 caracteres) son obligatorios.' });
  }

  const users = await readUsers();
  const exists = users.some((user) => user.email.toLowerCase() === email.toLowerCase());
  if (exists) {
    return res.status(409).render('register', { error: 'Ese usuario ya existe.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  users.push({ email, passwordHash });
  await writeUsers(users);

  req.session.user = { email };
  return res.redirect('/tienda');
});

app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/tienda');
  return res.render('login', { error: null });
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const users = await readUsers();
  const user = users.find((entry) => entry.email.toLowerCase() === (email || '').toLowerCase());

  if (!user) {
    return res.status(401).render('login', { error: 'Credenciales inválidas.' });
  }

  const validPassword = await bcrypt.compare(password || '', user.passwordHash);
  if (!validPassword) {
    return res.status(401).render('login', { error: 'Credenciales inválidas.' });
  }

  req.session.user = { email: user.email };
  return res.redirect('/tienda');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

app.get('/tienda', requireAuth, (req, res) => {
  const categories = groupBooksByCategory();
  res.render('store', {
    user: req.session.user,
    categories,
    mpEnabled: Boolean(process.env.MP_ACCESS_TOKEN),
    appUrl: process.env.APP_URL || `http://localhost:${PORT}`,
    query: req.query,
    whatsappNumber
  });
});

app.post('/create-preference', requireAuth, async (req, res) => {
  try {
    if (!process.env.MP_ACCESS_TOKEN) {
      return res.status(500).json({ error: 'Falta MP_ACCESS_TOKEN en .env' });
    }

    const { bookId } = req.body;
    const book = books.find((item) => item.id === Number(bookId));
    if (!book) {
      return res.status(404).json({ error: 'Libro no encontrado.' });
    }

    const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });
    const preference = new Preference(client);

    const baseUrl = process.env.APP_URL || `http://localhost:${PORT}`;

    const result = await preference.create({
      body: {
        items: [
          {
            id: String(book.id),
            title: book.title,
            quantity: 1,
            unit_price: Number(book.price),
            currency_id: 'ARS'
          }
        ],
        back_urls: {
          success: `${baseUrl}/tienda?status=success`,
          pending: `${baseUrl}/tienda?status=pending`,
          failure: `${baseUrl}/tienda?status=failure`
        },
        auto_return: 'approved'
      }
    });

    return res.json({ initPoint: result.init_point });
  } catch (error) {
    return res.status(500).json({ error: 'No se pudo crear la preferencia de pago.', detail: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor activo en http://localhost:${PORT}`);
});
