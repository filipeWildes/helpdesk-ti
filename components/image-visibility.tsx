"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icons";
import { buttonSecondary } from "./ui";

const STORAGE_KEY = "helpdesk.photos.visible";

/** Alterna a exibição das miniaturas nas listagens. */
export function ImageVisibilityToggle() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let next = true;
    try {
      next = window.localStorage.getItem(STORAGE_KEY) !== "0";
    } catch {
      // Sem armazenamento local: mantém as imagens visíveis.
    }
    setVisible(next);
    document.documentElement.dataset.photos = next ? "visible" : "hidden";
  }, []);

  function toggle() {
    setVisible((current) => {
      const next = !current;
      document.documentElement.dataset.photos = next ? "visible" : "hidden";
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Sem armazenamento local: a escolha vale apenas nesta tela.
      }
      return next;
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={visible}
      title={visible ? "Ocultar imagens das listas" : "Mostrar imagens das listas"}
      className={buttonSecondary}
    >
      <Icon name={visible ? "olho" : "olho_fechado"} className="h-4 w-4" />
      {visible ? "Imagens visíveis" : "Imagens ocultas"}
    </button>
  );
}
