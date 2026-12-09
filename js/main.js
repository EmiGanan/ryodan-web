(() => {
  "use strict";

  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const snap = /[?&]snap\b/.test(location.search);   // vista estática para capturas de pantalla

  /* Menú móvil */
  const nav = document.querySelector(".nav");
  const toggle = document.querySelector(".nav__toggle");
  const menu = document.getElementById("menu");

  const setOpen = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  };

  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });

  /* Escalonado: cada hijo recibe su posición para retrasar su entrada */
  document.querySelectorAll(".caps__grid, .steps, .values__in, .svc-list, .brands").forEach((group) => {
    Array.from(group.children).forEach((child, i) => child.style.setProperty("--i", i));
  });

  /* Aparición al hacer scroll (y dibujo de las ilustraciones) */
  const items = document.querySelectorAll(".reveal");
  if (snap || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
  } else {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      }
    }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
    items.forEach((el) => io.observe(el));
  }

  /* Avance de lectura y línea de tiempo del protocolo */
  const bar = document.querySelector(".progress i");
  const stepsWrap = document.querySelector(".steps-wrap");
  const steps = stepsWrap ? Array.from(stepsWrap.querySelectorAll(".step")) : [];
  let ticking = false;

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  const update = () => {
    ticking = false;
    const vh = window.innerHeight;

    if (bar) {
      const max = root.scrollHeight - vh;
      root.style.setProperty("--sp", max > 0 ? clamp(window.scrollY / max, 0, 1).toFixed(4) : "0");
    }

    if (stepsWrap) {
      let p;
      if (snap) {
        p = 1;
      } else {
        const r = stepsWrap.getBoundingClientRect();
        p = clamp((vh * 0.68 - r.top) / Math.max(r.height, vh * 0.45), 0, 1);
      }
      stepsWrap.style.setProperty("--p", p.toFixed(4));
      steps.forEach((step, i) => {
        const need = steps.length > 1 ? (i / (steps.length - 1)) * 0.94 : 0;
        step.classList.toggle("is-on", p > 0.02 && p >= need);
      });
    }
  };

  const schedule = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  update();

  /* Héroe: la luz y la retícula siguen al puntero (solo con ratón) */
  const hero = document.querySelector(".hero");
  if (hero && !reduce && window.matchMedia("(pointer: fine)").matches) {
    let raf = 0, px = 0, py = 0;
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      px = e.clientX - r.left;
      py = e.clientY - r.top;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          hero.style.setProperty("--mx", px + "px");
          hero.style.setProperty("--my", py + "px");
        });
      }
    }, { passive: true });
  }

  /* Principios: luz difusa que sigue al puntero dentro de cada columna */
  if (!reduce && window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".values li").forEach((li) => {
      li.addEventListener("pointermove", (e) => {
        const r = li.getBoundingClientRect();
        li.style.setProperty("--px", (e.clientX - r.left) + "px");
        li.style.setProperty("--py", (e.clientY - r.top) + "px");
      }, { passive: true });
    });
  }

  /* Formulario: se envía a Web3Forms (api.web3forms.com), que lo entrega por correo a
     ventas@ryodan.com.mx. La llave (access_key, en el HTML) es pública por diseño. */
  const form = document.getElementById("form");
  if (form) {
    const LLAVE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const estado = form.querySelector(".form__status");
    const boton = form.querySelector('button[type="submit"]');
    const etiqueta = boton.querySelector(".cta__label");
    const textoBoton = etiqueta.innerHTML;
    const hecho = form.querySelector(".form__done");

    /* Si llega desde la página de un servicio (index.html?servicio=redes), lo deja elegido */
    const pedido = new URLSearchParams(location.search).get("servicio");
    if (pedido) {
      const llano = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      const opcion = Array.from(form.elements.Servicio.options).find((o) => llano(o.value) === llano(pedido));
      if (opcion) opcion.selected = true;
    }

    const avisar = (txt, error) => {
      estado.textContent = txt;
      estado.classList.toggle("is-err", !!error);
    };
    const ocupado = (si) => {
      boton.disabled = si;
      etiqueta.innerHTML = si ? "Enviando…" : textoBoton;
    };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      avisar("");

      const datos = Object.fromEntries(new FormData(form));
      if (!LLAVE.test(String(datos.access_key || ""))) {
        avisar("El formulario aún no está configurado. Inténtelo más tarde.", true);
        return;
      }
      datos.botcheck = form.elements.botcheck.checked;
      datos.subject = "Contacto web · " + (datos.Servicio || "") + (datos.Nombre ? " · " + datos.Nombre : "");

      ocupado(true);
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), 20000);
      try {
        const r = await fetch(form.action, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(datos),
          signal: corte.signal
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.success) throw new Error(j.message || "HTTP " + r.status);
        form.reset();
        form.classList.add("is-sent");
        hecho.focus();
      } catch (err) {
        avisar("No pudimos enviar su mensaje. Inténtelo de nuevo en unos minutos o escríbanos a ventas@ryodan.com.mx.", true);
      } finally {
        clearTimeout(reloj);
        ocupado(false);
      }
    });
  }

  /* Año del pie */
  const year = document.getElementById("anio");
  if (year) year.textContent = new Date().getFullYear();
})();
