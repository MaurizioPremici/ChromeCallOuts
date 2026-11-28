# ChromeCallOuts 1.0.0

Estensione Chrome Manifest V3 con pannello laterale scuro e callout richiudibili. Non è un plugin per Obsidian.

## Installazione
1. Estrai lo ZIP in una cartella permanente.
2. Apri `chrome://extensions`, attiva Modalità sviluppatore e seleziona Carica estensione non pacchettizzata.
3. Seleziona la cartella contenente `manifest.json`.
4. Fissa l'icona e premila per aprire il pannello laterale.

## Uso
- **+ Callout** crea una nota con titolo e testo modificabili.
- La freccia espande o comprime; **⋯** apre la personalizzazione del singolo callout (colore, testo, font, grassetto, riordino, eliminazione).
- L'ingranaggio imposta i valori predefiniti per i prossimi callout e consente di esportare/importare un backup JSON.
- I dieci font utilizzano i caratteri installati nel sistema, con fallback locali. Non occorre Internet.

## Salvataggio automatico
Ogni modifica viene salvata subito in un journal sincrono locale e in `chrome.storage.local`. Il pannello recupera la copia più recente all'apertura. Non esiste un pulsante Salva. La scritta in alto indica lo stato del salvataggio; eventuali errori sono segnalati.

Le note sono locali al profilo Chrome, non sincronizzate con altri computer. Per aggiornare, sostituire i file nella stessa cartella e ricaricare l'estensione, senza disinstallarla. La rimozione dell'estensione, la cancellazione del profilo o la perdita del disco possono cancellare le note: esportare un backup periodicamente. L'importazione sostituisce le note esistenti dopo conferma.

Permessi: `sidePanel`, `storage`. Nessun accesso alle pagine web, nessun servizio esterno. Chrome 116 o superiore.

## Verifica
`node tests/autosave.test.cjs` — 14/14 verifiche del modello e del salvataggio con API simulate. `node --check` superato per entrambi i file JavaScript. Il collaudo del pannello nativo nel browser non è stato completato a causa di restrizioni dell'ambiente Chromium.
