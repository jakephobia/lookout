# LOOKOUT
## Master Design & Technical Specification Document
### Version 1.0

---

# Executive Summary

LOOKOUT è un'applicazione desktop/web locale progettata per consentire la creazione visuale di email avanzate compatibili con Microsoft Outlook, Outlook Web e l'ecosistema Microsoft 365.

L'applicazione si ispira all'esperienza utente di Canva, ma è specificamente progettata per produrre output HTML ottimizzati per la compatibilità con Outlook.

Il principale problema che il software risolve è la difficoltà nel progettare email visivamente ricche mantenendo compatibilità con i motori di rendering utilizzati da Microsoft Outlook.

L'utente potrà creare layout mediante drag & drop, utilizzare forme vettoriali, inserire testi, immagini e contenitori annidati, mantenendo il controllo totale dell'aspetto grafico e ottenendo in uscita HTML compatibile con Outlook.

---

# Vision

Creare il miglior editor visuale locale per la progettazione di email Outlook-compatible.

L'esperienza d'uso deve essere simile a Canva.

L'output deve essere ottimizzato per Outlook.

L'utente non deve avere conoscenze HTML.

---

# Obiettivi del Progetto

## Obiettivo Principale

Consentire la progettazione visuale di email con editor drag & drop.

## Obiettivi Secondari

- Supportare Outlook Desktop
- Supportare Outlook Web
- Supportare Microsoft 365
- Supportare esportazione HTML
- Supportare copia diretta negli appunti
- Consentire la creazione di template personalizzati
- Consentire il riutilizzo degli elementi grafici

## Non Obiettivi (V1)

- Invio email
- Integrazione SMTP
- Integrazione Exchange
- Sistema di campagne email
- Marketing automation
- Collaborazione multiutente

---

# Paradigma Architetturale

Il sistema deve essere costruito secondo tre livelli distinti.

## Layer 1 - Visual Editor

Responsabile dell'interfaccia e dell'esperienza Canva-style.

Gestisce:

- Drag & drop
- Editing visuale
- Guide
- Livelli
- Formattazione

---

## Layer 2 - Project Model

Responsabile della persistenza.

Ogni progetto viene salvato come JSON.

Esempio:

- Pagina
- Elementi
- Proprietà
- Livelli
- Preset

---

## Layer 3 - Outlook Compiler

Responsabile della conversione.

Trasforma:

Visual Design

in

HTML Outlook Safe

---

# Utente Target

## Primario

Personale amministrativo

## Secondario

Marketing

## Terziario

Web Designer

## Quaternario

Utenti Microsoft 365

---

# Tecnologia Consigliata

## Frontend

React

Motivazione:

- Architettura component-based
- Ecosistema maturo
- Prestazioni adeguate
- Facilità di estensione

---

## Canvas Framework

Konva.js

Motivazione:

- Drag & drop nativo
- Ridimensionamento
- Rotazione
- Gestioni gruppi
- Layer multipli

---

## State Management

Zustand

Motivazione:

- Leggero
- Semplice
- Scalabile

---

## Build Tool

Vite

Motivazione:

- Velocità
- Semplicità

---

## Linguaggio

TypeScript

Motivazione:

- Robustezza
- Manutenibilità

---

# Layout Applicazione

┌────────────────────────────────────────────┐
│ MENU BAR                                   │
├────────────────────────────────────────────┤
│ TOOLBOX │ CANVAS │ PROPERTIES │
│          │        │            │
└────────────────────────────────────────────┘

---

# Area Toolbox

Contiene tutti gli elementi trascinabili.

## Categoria Testo

- Titolo
- Sottotitolo
- Paragrafo

---

## Categoria Forme

- Rettangolo
- Quadrato
- Cerchio
- Ellisse
- Linea

---

## Categoria Poligoni

- Triangolo
- Pentagono
- Esagono
- Ottagono

---

## Categoria Frecce

- Freccia Destra
- Freccia Sinistra
- Freccia Su
- Freccia Giù
- Freccia Doppia

---

## Categoria Banner

- Ribbon
- Chevron
- Nastro

---

## Categoria Stelle

- Stella 5 punte
- Stella 6 punte
- Stella 8 punte

---

## Categoria Business

- Badge
- Sigillo
- Etichetta
- Tag

---

## Categoria Callout

- Balloon
- Speech Bubble
- Callout Rettangolare

---

## Categoria Media

- Immagine
- GIF
- SVG

---

## Categoria Email

- Bottone CTA
- Divider
- Spacer

---

# Canvas

## Larghezza configurabile

Valori predefiniti:

- 600 px
- 650 px
- 700 px
- 750 px
- 800 px

Valore custom supportato.

---

# Sistema Guide

## Smart Guides

Linee automatiche per:

- allineamento verticale
- allineamento orizzontale
- centro canvas
- centro oggetti

---

## Distance Guides

Visualizzazione distanza tra oggetti.

Esempio:

Elemento A

20 px

Elemento B

20 px

Elemento C

---

# Snap Grid

Dimensioni supportate:

- 5 px
- 10 px
- 20 px

Attivabile/disattivabile.

---

# Sistema Layers

Ogni oggetto possiede:

- z-index
- lock
- visibility

Operazioni:

- porta avanti
- porta indietro
- porta in primo piano
- porta sullo sfondo

---

# Sistema Forme

Tutte le forme possiedono:

## Fill

- Colore solido
- Gradiente lineare
- Gradiente radiale

---

## Trasparenza

0 - 100%

---

## Bordi

Tipologie:

- none
- solid
- dashed
- dotted

---

## Spessore Bordo

0 - 20 px

---

## Round Corners

Configurabile.

---

## Rotazione

0 - 360°

---

## Ombre

Parametri:

- offset X
- offset Y
- blur
- spread
- colore

---

# Concetto di Container

Ogni forma può assumere due stati.

## Decorative Shape

Forma puramente visiva.

---

## Container Shape

Forma contenitore.

Può contenere:

- testo
- immagini
- altre forme

---

# Sistema Testo

Proprietà supportate.

## Font

- Arial
- Calibri
- Verdana
- Tahoma
- Georgia
- Trebuchet MS
- Times New Roman

---

## Formattazione

- Bold
- Italic
- Underline
- Strike
- Uppercase

---

## Proprietà

- Font Size
- Line Height
- Letter Spacing

---

## Allineamento

- Left
- Center
- Right
- Justify

---

# Sistema Immagini

Supportati:

- JPG
- PNG
- SVG
- GIF

---

## Proprietà

- Crop
- Resize
- Border
- Border Radius
- Opacity
- Shadow

---

## Azioni

- Upload
- Replace
- Remove

---

# Sistema Preset

L'utente può salvare:

## Text Preset

Esempio:

Titolo Corporate

---

## Shape Preset

Esempio:

Box Ateneo

---

## Button Preset

Esempio:

CTA Standard

---

# Asset Library

Repository locale.

Tipologie:

- immagini
- loghi
- SVG
- icone

Persistenza locale.

---

# Salvataggio Progetti

Formato:

.maildesigner

Internamente JSON.

---

# Schema Dati Base

Project

- Metadata
- Page Settings
- Layers
- Assets
- Elements
- Presets

---

# Safe Outlook Engine

Modulo dedicato alla verifica compatibilità.

---

## Livelli Compatibilità

### Verde

Compatibilità completa.

---

### Giallo

Compatibilità parziale.

---

### Rosso

Possibili problemi.

---

# Esempi Compatibilità

Rettangolo

Verde

Cerchio

Verde

Immagine

Verde

Gradienti

Giallo

Shadow avanzate

Giallo

Sovrapposizioni complesse

Rosso

Trasparenze multiple

Rosso

---

# Outlook Compiler

Pipeline:

Canvas

↓

Project JSON

↓

Outlook HTML Generator

↓

HTML Outlook Safe

---

# Principi del Compiler

L'output NON deve usare:

- CSS Grid
- Flexbox
- Posizionamenti complessi

---

# Tecniche Consentite

- Table Layout
- Inline CSS
- VML dove necessario

---

# Esportazioni

## HTML

File .html

---

## Clipboard

Copia HTML negli appunti.

---

## Preview

Anteprima Outlook.

---

# Modalità Wireframe

Rendering semplificato.

Visualizza:

- Box
- Titoli
- Immagini

Senza effetti grafici.

---

# Performance Target

Canvas:

100+ elementi simultanei.

Tempo salvataggio:

< 1 secondo

Tempo export:

< 2 secondi

---

# MVP V1

Funzionalità obbligatorie.

## Canvas

- Drag & Drop
- Zoom
- Pan
- Layers
- Guides
- Snap Grid

---

## Forme

- Libreria completa iniziale

---

## Testo

- Styling completo

---

## Immagini

- Gestione completa

---

## Container

- Annidamento elementi

---

## Salvataggio

- Progetti
- Preset

---

## Export

- HTML
- Copia HTML

---

## Safe Outlook

- Compatibilità visuale

---

# Visione Futura

Versione 2

- Template marketplace
- Libreria componenti condivisi
- Importazione HTML esistente
- Analisi automatica compatibilità Outlook
- Generatore layout AI
- Generatore email da prompt testuale

---

# Conclusione

LOOKOUT deve combinare un'esperienza di progettazione visuale semplice con l'affidabilità richiesta dall'ecosistema Microsoft Outlook.

Il principio architetturale fondamentale è:

"Massima libertà durante la progettazione, massima sicurezza durante l'esportazione."

Qualsiasi decisione futura dovrà rispettare tale principio.