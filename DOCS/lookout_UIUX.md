# LOOKOUT
# UI / UX SPECIFICATION DOCUMENT
## Version 1.0

---

# Scopo del Documento

Questo documento definisce:

- interfaccia utente
- comportamento dell'editor
- flussi utente
- disposizione dei pannelli
- interazioni
- shortcut
- esperienza d'uso

L'obiettivo è replicare la semplicità operativa di Canva mantenendo un workflow orientato alla creazione di email Outlook-compatible.

---

# Design Principles

## Principio 1

L'utente deve poter iniziare a progettare entro 10 secondi dall'apertura dell'app.

---

## Principio 2

Ogni funzione importante deve essere raggiungibile in massimo 2 click.

---

## Principio 3

La selezione di un elemento deve mostrare immediatamente tutte le proprietà modificabili.

---

## Principio 4

L'utente deve ricevere feedback visivo costante.

---

## Principio 5

Le limitazioni Outlook non devono interrompere il lavoro.

Devono essere segnalate ma non impedite.

---

# Layout Principale

```text
┌─────────────────────────────────────────────────────────────────┐
│ MENU BAR                                                       │
├─────────────────────────────────────────────────────────────────┤
│ TOOLBAR                                                        │
├────────────┬─────────────────────────────┬──────────────────────┤
│            │                             │                      │
│ TOOLBOX    │          CANVAS             │     PROPERTIES       │
│            │                             │                      │
│            │                             │                      │
├────────────┴─────────────────────────────┴──────────────────────┤
│ LAYERS PANEL                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

# Schermata Iniziale

All'apertura.

```text
+--------------------------------------------------+

     LOOKOUT

   [ Nuovo Progetto ]

   [ Apri Progetto ]

   [ Progetti Recenti ]

+--------------------------------------------------+
```

---

# Nuovo Progetto

Dialog:

```text
Nome Progetto

Larghezza Pagina

600
650
700
750
800
Custom

Modalità Safe Outlook

☑ Attiva

[ CREA ]
```

---

# Menu Bar

```text
File

Edit

View

Insert

Project

Export

Help
```

---

# File Menu

```text
Nuovo

Apri

Salva

Salva con nome

Importa

Esporta

Chiudi
```

---

# Edit Menu

```text
Undo

Redo

Cut

Copy

Paste

Duplicate

Delete

Select All
```

---

# Toolbar

```text
Undo

Redo

Zoom -

100%

Zoom +

Grid

Guides

Safe Outlook
```

---

# Toolbox

Posizionata a sinistra.

---

# Sezione Testi

```text
Titolo

Sottotitolo

Paragrafo
```

---

# Sezione Forme

```text
Rettangolo

Cerchio

Ellisse

Quadrato

Linea
```

---

# Forme Avanzate

```text
Triangolo

Pentagono

Esagono

Ottagono

Stella

Ribbon

Badge

Tag
```

---

# Frecce

```text
→

←

↑

↓

⇆
```

---

# Callout

```text
Speech Bubble

Balloon

Callout
```

---

# Media

```text
Immagine

SVG

GIF
```

---

# Componenti Email

```text
CTA

Divider

Spacer
```

---

# Modalità Inserimento

Ogni elemento può essere:

- trascinato
- doppio click
- inserito tramite menu contestuale

---

# Canvas

Elemento principale.

---

# Area Sicura

Larghezza visualizzata:

```text
600 px
```

(esempio)

centrata.

---

# Righelli

Visualizzare:

- righello orizzontale
- righello verticale

---

# Zoom

Supportare:

```text
25%

50%

75%

100%

125%

150%

200%
```

---

# Pan

Tasto spazio premuto.

Drag canvas.

---

# Selezione

Click

Seleziona elemento.

---

# Multi Selezione

Shift + click

---

# Drag Selection

Quadrato di selezione.

---

# Bounding Box

Quando selezionato:

```text
┌──────────────┐
│   elemento   │
└──────────────┘
```

Con:

- resize handles
- rotate handle

---

# Proprietà

Pannello destro.

Cambia a seconda dell'elemento selezionato.

---

# Tab Proprietà

## Design

## Layout

## Effects

## Advanced

---

# Proprietà Testo

```text
Font

Dimensione

Peso

Stile

Colore

Allineamento

Line Height

Letter Spacing
```

---

# Proprietà Forma

```text
Fill

Border

Border Width

Border Style

Opacity

Rotation
```

---

# Border Panel

```text
Solid

Dashed

Dotted

None
```

---

# Border Radius

Controlli:

```text
Top Left

Top Right

Bottom Left

Bottom Right
```

oppure

```text
Uniforme
```

---

# Fill Panel

```text
Solid

Linear Gradient

Radial Gradient
```

---

# Sistema Gradienti

Editor visuale.

```text
●────────────●
```

con stop multipli.

---

# Effects Panel

```text
Shadow

Opacity

Blur

Glow
```

---

# Proprietà Immagine

```text
Replace

Crop

Border

Radius

Opacity

Link
```

---

# Modalità Crop

Overlay interno.

Stile Canva.

---

# Proprietà Container

Nuova sezione.

```text
Padding

Spacing

Direction

Alignment
```

---

# Layers Panel

Posizionato in basso.

---

# Visualizzazione

```text
Titolo

Rettangolo 1

Immagine

Pulsante
```

---

# Azioni Layer

```text
Blocca

Nascondi

Duplica

Elimina
```

---

# Drag Layer

Per riordinare.

---

# Sistema Guide

Durante il trascinamento.

---

# Guide Allineamento

Colore:

Viola Canva.

---

# Guide Centro

Mostrate quando:

- centro canvas
- centro elemento

coincidono.

---

# Guide Distanza

Durante lo spostamento.

```text
20px
```

visualizzato.

---

# Snap Grid

Visualizzazione:

```text
□ □ □ □ □
□ □ □ □ □
```

---

# Modalità Wireframe

Shortcut:

W

---

# Rendering

Mostrare:

- bordi
- contenuti
- gerarchie

Nascondere:

- effetti
- gradienti
- ombre

---

# Asset Library

Pannello apribile.

Destra o sinistra.

---

# Struttura

```text
Loghi

Foto

SVG

Icone
```

---

# Upload Asset

Drag & drop.

---

# Preset Library

Pannello dedicato.

---

# Categorie

```text
Text Presets

Shape Presets

Button Presets
```

---

# Salvataggio Preset

Menu contestuale.

```text
Salva come preset
```

---

# Safe Outlook Panel

Pannello diagnostico.

---

# Visualizzazione

```text
✔ Compatibile

⚠ Compatibile Parzialmente

✖ Problematico
```

---

# Click Warning

Porta all'elemento.

---

# Preview Outlook

Pulsante toolbar.

---

# Modalità

Desktop Outlook

Outlook Web

Mobile

---

# Modalità Confronto

```text
Editor | Preview
```

affiancati.

---

# Export Dialog

```text
Esporta HTML

Copia HTML

Salva HTML

Annulla
```

---

# Copia HTML

Messaggio:

```text
HTML copiato negli appunti.
```

---

# Shortcut Keyboard

CTRL+N

Nuovo progetto

---

CTRL+S

Salva

---

CTRL+Z

Undo

---

CTRL+Y

Redo

---

CTRL+D

Duplica

---

DELETE

Elimina

---

SPACE

Pan

---

G

Attiva Grid

---

W

Wireframe

---

P

Preview

---

# UX Workflow Principale

Step 1

Creazione progetto

↓

Step 2

Inserimento layout

↓

Step 3

Inserimento contenuti

↓

Step 4

Formattazione

↓

Step 5

Controllo Safe Outlook

↓

Step 6

Preview

↓

Step 7

Export HTML

↓

Step 8

Incolla in Outlook

---

# UX Goal Finale

L'utente deve poter progettare una email complessa senza scrivere codice, utilizzando un'esperienza quasi identica a Canva e ottenendo in uscita HTML compatibile con l'ecosistema Outlook.