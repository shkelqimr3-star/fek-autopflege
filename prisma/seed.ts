import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.inspectionPackage.createMany({
    skipDuplicates: true,
    data: [
      {
        name: "Basis Check",
        description: "Sicherheitscheck fuer Alltag, Saisonwechsel und schnelle Annahme.",
        basePrice: 39,
        checklist: JSON.stringify(["Lichtanlage", "Reifendruck", "Reifenverschleiss", "Oelstand", "Kuehlmittel", "Sichtpruefung Bremsen"])
      },
      {
        name: "Premium Check",
        description: "Erweiterter Werkstattcheck mit Diagnose, Fahrwerk und Komfortsystemen.",
        basePrice: 89,
        checklist: JSON.stringify(["Lichtanlage", "Reifendruck", "Reifenverschleiss", "Oelstand", "Kuehlmittel", "Sichtpruefung Bremsen", "Batterietest", "OBD Diagnose", "Fahrwerk", "Abgasanlage", "Klimaanlage"])
      },
      {
        name: "Gebrauchtwagen-Check",
        description: "Kaufpruefung mit Fehlerauslese, Chassispruefung, Bremsen, Reifen und Bericht.",
        basePrice: 149,
        checklist: JSON.stringify(["Vollpruefung vor Kauf", "Fehlerscan", "Chassis Check", "Bremszustand", "Reifenzustand", "Leckagepruefung", "Testbericht"])
      }
    ]
  });

  console.log("Inspektionspakete ergänzt. Bestehende Daten bleiben unverändert.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
