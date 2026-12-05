# ChromeCallOuts 1.3.0

Estensione Chrome Manifest V3 con pannello laterale scuro e callout richiudibili.

## Novità

- **Barre dai colori pieni:** intestazione e bordo usano esattamente il colore scelto. Il bianco `#ffffff` resta bianco; il contenuto interno mantiene la tinta scura originale e lo sfondo del pannello resta nero.
- **Titolo personalizzabile:** i selettori **Barra**, **Titolo** e **Testo** sono indipendenti. **Auto** ripristina il contrasto automatico del titolo; le icone restano leggibili automaticamente. Anche le preferenze per i nuovi callout includono il colore del titolo.
- **Riordino con trascinamento:** trascina la maniglia a sei punti a sinistra nella posizione desiderata. Una linea indica dove sarà inserita la nota; vicino ai bordi il pannello scorre. L’ordine viene salvato automaticamente. Restano disponibili le frecce nelle impostazioni.
- **Ingranaggio per ogni callout** al posto dei tre puntini.
- **Interfaccia solo note:** rimossi i blocchi Codice e Checklist. Gli eventuali contenuti già salvati sono convertiti una sola volta in normale testo modificabile, mantenendo codice, linguaggio e stato delle attività. I contenuti dei blocchi supportati dalle versioni precedenti restano leggibili e modificabili.

## Aggiornamento dalla versione precedente

1. Nel pannello attuale, apri l’ingranaggio generale ed esporta un backup JSON.
2. Estrai la nuova versione e copia i file **nella stessa cartella già caricata da Chrome**, sostituendo quelli precedenti.
3. Apri `chrome://extensions` e premi **Ricarica** sulla scheda ChromeCallOuts.
4. Riapri il pannello. Note, ordine e personalizzazioni vengono recuperati automaticamente.

**Non disinstallare l’estensione e non caricarla da una cartella diversa per aggiornarla:** le note appartengono all’identità dell’estensione nel profilo Chrome. In caso di nuova installazione, puoi recuperarle importando il backup.

## Prima installazione

1. Estrai lo ZIP in una cartella permanente.
2. Apri `chrome://extensions`, attiva **Modalità sviluppatore** e seleziona **Carica estensione non pacchettizzata**.
3. Seleziona la cartella contenente `manifest.json`.
4. Fissa l’icona e premila per aprire il pannello laterale.

## Uso

- **＋ Callout** crea una nota con titolo e testo modificabili.
- La freccia accanto al titolo espande o comprime la nota.
- L’ingranaggio della nota apre colori, font, grassetto, frecce di riordino ed eliminazione.
- Trascina la maniglia a sei punti per spostare la nota anche di molte posizioni. Con la maniglia selezionata, **↑ / ↓** la spostano di una posizione e **Home / End** la portano all’inizio o alla fine.
- L’ingranaggio generale imposta l’aspetto dei prossimi callout e gestisce i backup JSON.
- **Copia MD** copia tutte le note, incluse quelle chiuse, in Markdown compatibile con i callout di Obsidian. Mantiene ordine, titoli, contenuti e stato aperto/chiuso. Colori e font sono conservati nel backup JSON.
- I dieci font utilizzano i caratteri installati nel sistema, con fallback locali. Non occorre Internet.

## Salvataggio

Ogni modifica e ogni riordino vengono salvati in un journal sincrono locale e in `chrome.storage.local`. Il pannello recupera la copia più recente all’apertura. Lo stato del salvataggio appare in alto; eventuali errori sono segnalati.

La chiave di salvataggio esistente resta `obsidianStyleNotes.v1`; i dati interni passano allo schema 2 per rappresentare note semplici e colore del titolo. I vecchi backup sono importabili; la conversione non duplica i contenuti se una nota viene riaperta più volte. L’importazione sostituisce le note esistenti dopo conferma.

Le note sono locali al profilo Chrome e non sono sincronizzate con altri computer. La rimozione dell’estensione o la perdita del profilo possono cancellarle: conserva un backup periodico.

Permessi: `sidePanel`, `storage`. Nessun accesso alle pagine web, nessun servizio esterno. Chrome 116 o superiore.

## Verifica

```sh
node --test tests/*.test.cjs
```

Nel repository, le suite verificano salvataggio e recupero, migrazione dei vecchi blocchi, riordino, esportazione Markdown e colori del titolo. La suite autosave usa un archivio Chrome simulato.

Il test browser `tests/browser.test.py` carica invece l’estensione reale in un profilo Chromium temporaneo, tramite Playwright. Può essere eseguito manualmente in un ambiente Linux con Playwright e Chromium; salva screenshot e risultati nella cartella `test-results`.

**Stato della verifica 1.3.0:** 19 test Node superati, incluse le 14 verifiche interne autosave. Il pacchetto ZIP è stato consegnato e approvato dall’utente. Il test browser automatizzato è predisposto ma non è stato eseguito; l’approvazione dell’utente resta distinta da quel controllo.

Il pacchetto approvato è `releases/ChromeCallOuts-1.3.0.zip`; il checksum è in `releases/SHA256SUMS.txt`.
