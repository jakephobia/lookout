# LOOKOUT
# TECHNICAL ARCHITECTURE & ENGINEERING HANDOFF
## Versione 1.0

---

# Scopo del Documento

Questo documento definisce:

- architettura software
- struttura applicativa
- modello dati
- componenti React
- gestione stato
- sistema canvas
- sistema guide
- sistema esportazione Outlook
- formato salvataggio progetto
- roadmap tecnica

È il documento di riferimento per lo sviluppo.

---

# Architettura Generale

Il sistema adotta un'architettura a livelli.

```text
┌─────────────────────────┐
│         UI Layer        │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│      Editor Engine      │
└──────────┬──────────────┘
           │
           ▼
┌─────────────────────────┐
│      State Store        │
└──────────┬──────────────┘
           │
   ┌───────┴────────┐
   ▼                ▼

Persistence     Export Engine

                    │
                    ▼

            Outlook Compiler
```

---

# Stack Tecnologico

## Frontend

React

Versione minima: 18+

---

## Linguaggio

TypeScript

Strict Mode obbligatorio.

---

## Build

Vite

---

## State Management

Zustand

---

## Canvas

React-Konva

---

## Utility

uuid

---

## Storage

IndexedDB

con fallback LocalStorage.

---

# Struttura Cartelle

```text
src/

├── app
│
├── components
│
├── canvas
│
├── editor
│
├── properties
│
├── layers
│
├── storage
│
├── compiler
│
├── validation
│
├── presets
│
├── assets
│
├── hooks
│
├── types
│
└── utils
```

---

# Struttura UI

```text
┌──────────────────────────────────────┐
│ Toolbar                              │
├──────────────────────────────────────┤
│ Toolbox │ Canvas │ Properties Panel  │
├──────────────────────────────────────┤
│ Layers                               │
└──────────────────────────────────────┘
```

---

# Modello Dati

Ogni progetto è un documento JSON.

Root:

```typescript
Project
```

---

# Project Interface

```typescript
interface Project {
  id: string;
  name: string;
  version: string;

  page: PageSettings;

  assets: Asset[];

  presets: Preset[];

  elements: CanvasElement[];

  createdAt: string;

  updatedAt: string;
}
```

---

# Page Settings

```typescript
interface PageSettings {

  width:number;

  height:number;

  backgroundColor:string;

  gridSize:number;

  safeOutlook:boolean;
}
```

---

# Element Base Model

Tutti gli elementi derivano da:

```typescript
interface CanvasElement {
 id:string;

 type:string;

 x:number;
 y:number;

 width:number;
 height:number;

 rotation:number;

 opacity:number;

 locked:boolean;

 visible:boolean;

 zIndex:number;
}
```

---

# Tipologie Elementi

```typescript
TEXT

IMAGE

SHAPE

BUTTON

DIVIDER

GROUP

CONTAINER
```

---

# Text Element

```typescript
interface TextElement
extends CanvasElement {

 content:string;

 fontFamily:string;

 fontSize:number;

 fontWeight:number;

 color:string;

 lineHeight:number;

 letterSpacing:number;

 textAlign:string;
}
```

---

# Image Element

```typescript
interface ImageElement
extends CanvasElement {

 src:string;

 alt:string;

 fit:"contain" | "cover";

 borderRadius:number;
}
```

---

# Shape Element

```typescript
interface ShapeElement
extends CanvasElement {

 shapeType:string;

 fill:string;

 stroke:string;

 strokeWidth:number;

 borderStyle:string;
}
```

---

# Supported Shape Types

```text
rectangle

roundedRectangle

square

circle

ellipse

triangle

pentagon

hexagon

octagon

arrowRight

arrowLeft

arrowUp

arrowDown

doubleArrow

badge

tag

ribbon

speechBubble

star5

star6

star8
```

---

# Container System

Principio fondamentale.

Qualsiasi Shape può essere promossa a Container.

```typescript
interface ContainerElement
extends ShapeElement {

 children:string[];
}
```

---

# Tree Relationship

```text
Container
│
├── Text
├── Image
├── Shape
└── Container
```

Annidamento massimo consigliato:

10 livelli.

---

# Layer Manager

Ogni elemento possiede:

```typescript
layerId

zIndex

locked

hidden
```

---

# Layer Operations

```text
Move Forward

Move Backward

Bring To Front

Send To Back

Lock

Unlock

Hide

Show
```

---

# Selection System

Supportare:

Singola selezione

Multi selezione

Shift Select

Drag Select

---

# Smart Guides System

Tipologia guide:

## Vertical Alignment

```text
│
│
│
```

---

## Horizontal Alignment

```text
──────────────
```

---

## Center Alignment

```text
Canvas Center
```

---

## Edge Alignment

```text
Left

Right

Top

Bottom
```

---

# Distance System

Quando due elementi hanno spaziature equivalenti.

Visualizzare:

```text
20px
```

tra gli elementi.

---

# Snap Engine

Modalità supportate.

```text
None

5px

10px

20px
```

---

# Undo/Redo

Architettura Command Pattern.

Stack:

```typescript
undoStack

redoStack
```

Profondità minima:

100 operazioni.

---

# Preset System

Tipi.

## Text Preset

```json
{
 "font":"Calibri",
 "size":16
}
```

---

## Shape Preset

```json
{
 "fill":"#0055AA"
}
```

---

## Button Preset

```json
{
 "background":"#0055AA"
}
```

---

# Asset Library

```typescript
interface Asset {

 id:string;

 type:string;

 name:string;

 path:string;
}
```

---

# Storage Architecture

Persistenza:

```text
IndexedDB
```

principale.

```text
LocalStorage
```

fallback.

---

# Formato File Progetto

Estensione:

```text
.maildesigner
```

Contenuto:

```json
{
  "project": {}
}
```

---

# Export Engine

Responsabile della generazione.

Input:

```text
Project JSON
```

Output:

```text
HTML Outlook Safe
```

---

# Processo Export

```text
Canvas

↓

Element Tree

↓

Layout Tree

↓

Email Layout Tree

↓

HTML Builder

↓

HTML Output
```

---

# Outlook Compiler

Modulo critico.

---

# Regole Compiler

NON utilizzare:

```text
CSS Grid

Flexbox

Position Fixed

Position Absolute Complesso
```

---

# Consentito

```text
Tables

Nested Tables

Inline CSS
```

---

# Compiler Strategy

Ogni elemento visuale deve essere convertito.

Esempio:

```text
Rectangle
```

diventa

```html
<table>
<tr>
<td>
```

---

# Text Renderer

Conversione:

```text
Text Element
```

↓

```html
<p style="...">
```

---

# Image Renderer

Conversione:

```html
<img>
```

con stili inline.

---

# Button Renderer

Generazione Outlook-safe.

Versione avanzata:

VML

Versione fallback:

HTML table.

---

# Safe Outlook Validator

Analizza il progetto.

---

# Output Validator

Restituisce:

```typescript
SAFE

PARTIAL

UNSAFE
```

---

# Compatibilità Matrix

## SAFE

- testo
- immagini
- bordi
- tabelle

---

## PARTIAL

- gradienti
- ombre

---

## UNSAFE

- overlay multipli
- trasparenze complesse

---

# Preview Engine

Due modalità.

## Editor Preview

Rendering React-Konva.

---

## Outlook Preview

Rendering simulato.

Utilizza lo stesso compiler.

---

# Performance Requirements

Canvas:

100 elementi

Target:

60 FPS

---

# Memory Limits

Dimensione media progetto:

< 20 MB

---

# Autosave

Intervallo:

30 secondi

oppure

modifica significativa.

---

# Keyboard Shortcuts

```text
CTRL+C

CTRL+V

CTRL+X

CTRL+Z

CTRL+Y

CTRL+D

DELETE
```

---

# Roadmap Tecnica

## Sprint 1

Core Architecture

Project Model

Store

Canvas

Selection

---

## Sprint 2

Shapes

Text

Images

Layers

Guides

---

## Sprint 3

Containers

Presets

Asset Library

Save Load

---

## Sprint 4

Compiler

Outlook Engine

Safe Validator

Export

---

## Sprint 5

Optimization

QA

Bug Fix

Documentation

Release Candidate

---

# Definition Of Done

Un rilascio V1 è considerato completato quando:

- Canvas funzionante
- Drag & Drop stabile
- Forme vettoriali operative
- Container operativi
- Preset salvabili
- Asset Library operativa
- Salvataggio progetto funzionante
- Export HTML funzionante
- Copia HTML funzionante
- Safe Outlook Validator funzionante
- Preview Outlook disponibile

---

# Principio Architetturale Fondamentale

L'editor deve sempre privilegiare la libertà creativa dell'utente.

Il compiler Outlook deve essere responsabile della trasformazione dell'output in una rappresentazione compatibile.

Nessuna funzione dell'editor deve essere progettata esclusivamente in funzione delle limitazioni di Outlook.

Le limitazioni devono essere intercettate e gestite dal Safe Outlook Validator e dall'Outlook Compiler.