import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NC Service — Controle de Cargas" },
      { name: "description", content: "Cadastre saídas e acompanhe o peso das NFs por dia e por caminhão." },
      { property: "og:title", content: "NC Service — Controle de Cargas" },
      { property: "og:description", content: "Cadastre saídas e acompanhe o peso das NFs por dia e por caminhão." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: () => { throw redirect({ to: "/app" }); },
});
