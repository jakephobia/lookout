# CRITERI DI ACCETTAZIONE V1 - LOOKOUT

Criteri binari (PASS/FAIL). Ogni criterio deve essere verificabile senza ambiguità.

## 1. Caricamento app
- [ ] L'app è pronta (schermata iniziale interattiva) entro 3s cold start (binario: sì/no). *Nota: il target UX "iniziare a progettare entro 10s" include l'azione utente.*

## 2. Creazione progetto
- [ ] È possibile creare un nuovo progetto con nome e larghezza pagina (600/650/700/750/800/custom) (binario: sì/no)
- [ ] La modalità Safe Outlook è attivabile/disattivabile al creazione progetto (binario: sì/no)
- [ ] Il progetto salvato ha estensione `.maildesigner` e contenuto JSON valido (binario: sì/no)

## 3. Canvas e selezione
- [ ] Si possono trascinare elementi dalla Toolbox sul Canvas (binario: sì/no)
- [ ] Si può selezionare un elemento con click singolo (binario: sì/no)
- [ ] Si può selezionare multiplo con Shift+click (binario: sì/no)
- [ ] Si può fare drag selection con quadrato (binario: sì/no)
- [ ] Il bounding box con resize/rotate handles appare quando un elemento è selezionato (binario: sì/no)

## 4. Elementi e toolbox
- [ ] Sono disponibili tutte le categorie: Testo, Forme, Poligoni, Frecce, Banner, Stelle, Business, Callout, Media, Email (binario: sì/no)
- [ ] Ogni elemento ha pannello proprietà Design/Layout/Effects/Advanced (binario: sì/no)
- [ ] Si possono salvare preset Text/Shape/Button (binario: sì/no)

## 5. Container e layers
- [ ] Qualsiasi Shape può essere promossa a Container con annidamento fino a 10 livelli, warning oltre 4 (binario: sì/no)
- [ ] Il pannello Layers mostra z-index, lock, visibility per ogni elemento (binario: sì/no)
- [ ] Operazioni layer: porta avanti, indietro, primo piano, sfondo (binario: sì/no)

## 6. Salvataggio e autosave
- [ ] Salvataggio progetto completo in < 1 secondo (binario: sì/no)
- [ ] Autosave attivo ogni 30 secondi o modifica significativa (binario: sì/no)
- [ ] Progetto salvato è ricaricabile correttamente (binario: sì/no)

## 7. Export HTML
- [ ] Export HTML generato senza CSS Grid, Flexbox, Position Fixed (binario: sì/no)
- [ ] Export HTML include doctype HTML5 e conditional comments `<!--[if mso]>` (binario: sì/no)
- [ ] Copia HTML negli appunti con messaggio di conferma (binario: sì/no)

## 8. Safe Outlook Validator
- [ ] Il validator restituisce esito SAFE / PARTIAL / UNSAFE (binario: sì/no)
- [ ] Il validator riporta per elemento `{type, code, message, fixHint}` (binario: sì/no)

## 9. Preview
- [ ] Preview editor (React-Konva) disponibile (binario: sì/no)
- [ ] Preview Outlook simulato (iframe) disponibile (binario: sì/no)

## 10. Prestazioni
- [ ] Canvas gestisce 100+ elementi simultanei a ≥55 FPS mediani (p50) su 30s; target 60 FPS p95 (binario: sì/no)
- [ ] Tempo export < 2 secondi (binario: sì/no)
- [ ] Progetto `.maildesigner` < 20 MB (binario: sì/no)
- [ ] Bundle produzione ≤ 5 MB gzipped (binario: sì/no)
- [ ] Memoria heap ≤ 200 MB su progetto massimo (binario: sì/no)