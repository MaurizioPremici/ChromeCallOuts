# ChromeCallOuts 1.2.0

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

## Nuovo in 1.2.0
- I blocchi di codice mostrano un'anteprima con evidenziazione della sintassi, ad esempio Python (predefinito), JavaScript, TypeScript, Bash, JSON, C/C++, C#, SQL e YAML. HTML e CSS hanno supporto lessicale di base. Seleziona un linguaggio o scrivilo nel campo; quelli non supportati restano testo semplice. **Modifica** e **Anteprima** alternano editing e lettura; un doppio click sul codice apre l'editor. Il pulsante Copia copia il sorgente esatto. L'editor e l'anteprima sono locali e non eseguono codice. Evidenziazione lessicale, non un parser completo; per testi oltre 200.000 caratteri si usa testo semplice.

## Nuovo in 1.1.0
- In ogni callout, **+ Codice** aggiunge un blocco editabile con linguaggio e pulsante Copia (solo codice, senza delimitatori Markdown).
- **+ Checklist** aggiunge attività modificabili, spuntabili e cancellabili, con contatore.
- **Copia MD** in alto copia tutte le note, incluse quelle chiuse, in Markdown compatibile con Obsidian. Incollare in Obsidian con Cmd+V o Ctrl+V. Il formato preserva titoli, stato espanso/compresso, testo, blocchi di codice e checklist. I colori e i font personalizzati restano in ChromeCallOuts e nel backup JSON, perché non hanno equivalenti standard Markdown.
- Le note esistenti sono compatibili: nessuna modifica alla chiave di salvataggio; i nuovi blocchi vengono salvati automaticamente e inclusi nei backup JSON. Nessun terminale o esecuzione di comandi.

## Salvataggio automatico
Ogni modifica viene salvata subito in un journal sincrono locale e in `chrome.storage.local`. Il pannello recupera la copia più recente all'apertura. Non esiste un pulsante Salva. La scritta in alto indica lo stato del salvataggio; eventuali errori sono segnalati.

Le note sono locali al profilo Chrome, non sincronizzate con altri computer. Per aggiornare, sostituire i file nella stessa cartella e ricaricare l'estensione, senza disinstallarla. La rimozione dell'estensione, la cancellazione del profilo o la perdita del disco possono cancellare le note: esportare un backup periodicamente. L'importazione sostituisce le note esistenti dopo conferma.

Permessi: `sidePanel`, `storage`. Nessun accesso alle pagine web, nessun servizio esterno. Chrome 116 o superiore.

## Verifica
Test originali del salvataggio in `tests/autosave.test.cjs` (14 verifiche della v1.0.0). Per v1.1.0: 16 controlli di normalizzazione ed esportazione Markdown eseguiti. Per v1.2.0: 20 controlli del tokenizer eseguiti. Il collaudo UI e la regressione completa del salvataggio in Chrome reale restano da effettuare.
