## Vision globale

# General

Construis un VSTO Add-in pour Microsoft Project en C#, puis embarque une application HTML/CSS/JS existante dans un Custom Task Pane via WebView2. L'application en question se trouve dans le dossier C:\Users\yoram\OneDrive - Technion\Archives Consultant\06. Developpement web\project-navigator-addin 

# Architecture cible - Ce que fait chaque couche
1. Couche native C# / VSTO
Elle gère :
- le chargement dans MS Project ;
- le Ribbon ;
- les événements Project ;
- l’accès au modèle objet COM de Project ;
- l’installation / le déploiement.

2. Couche UI web
Elle reste en :
- HTML
- CSS
- JavaScript
Elle s’affiche dans un WebView2 hébergé dans un UserControl WinForms, lui-même placé dans le Custom Task Pane. Les task panes VSTO reposent bien sur des contrôles Windows Forms, ce qui rend ce montage naturel.

3. Couche bridge JS ↔ C#
Elle sert à :
- renvoyer des données Project vers le frontend ;
- pousser des notifications ou événements Project vers le frontend. WebView2 est précisément conçu pour faire dialoguer contenu web et hôte natif.

# Visibilité de l'add-in

Faire “comme une vue native” type Gantt, avec mise à jour automatique
- l’utilisateur modifie une tâche dans Project ;
- ton VSTO capte l’événement ;
- il envoie un message JSON au WebView ;
- ton UI se met à jour instantanément.

Project expose par exemple des événements comme Project.Change, Application.ProjectBeforeTaskChange et Application.ProjectBeforeTaskChange2, ce qui permet une logique de suivi temps réel. Microsoft précise aussi que Project.Change ne couvre pas tout, par exemple les changements de vue, filtres ou mise en forme.

# Lancement de l'add-in

Il faut faire deux options de lancement:
- Option A : ouverture explicite via bouton Ribbon / menu add-in ;
- Option B : ouverture automatique quand l’utilisateur active la vue dédiée.

Ces deux modes ne se contredisent pas. Ils se complètent très bien. Le seul point important, c’est d’avoir un gestionnaire d’ouverture unique pour éviter :
- deux fenêtres ouvertes en parallèle,
- des réinitialisations inutiles,
- des boucles d’activation.

Ce que ça donnerait côté UX
Mode 1 — manuel

L’utilisateur clique sur :
- Ouvrir la vue avancée

L'add-in :
- applique la vue Project native ;
- ouvre la fenêtre web si elle n’est pas déjà ouverte ;
- lui donne le focus si elle existe déjà ;
- lance la synchro initiale.

Mode 2 — automatique

L’utilisateur choisit dans les vues :
- Vue Planning Avancée

Ton add-in détecte le changement de vue, puis :
- vérifie que c’est bien ta vue ;
- ouvre la fenêtre web si besoin ;
- recharge ou resynchronise le contexte.

C’est cohérent avec le fait que Project permet d’appliquer des vues via ViewApply, et que WindowViewChange se déclenche après un changement de vue dans la fenêtre projet.

Le vrai point technique : ne pas coder deux logiques différentes

Il faut une seule méthode centrale, du genre :
OpenAdvancedView(triggerSource) ou 
EnsureAdvancedViewWindowVisible(triggerSource)

Ensuite :
- le bouton Ribbon appelle cette méthode ;
- l’événement de changement de vue appelle cette même méthode.

Comme ça, tu n’as qu’un seul comportement métier.

Logique recommandée

Je te conseille cette règle :

Si la fenêtre n’est pas ouverte
- la créer ;
- charger WebView2 ;
- envoyer l’état initial du projet.

Si la fenêtre est déjà ouverte
- ne pas recréer ;
- simplement la remettre au premier plan ;
- demander un refresh ciblé si nécessaire.

Si l’utilisateur ferme la fenêtre manuellement
- tu gardes une référence à null ou un flag IsClosed;
- au prochain bouton Ribbon ou prochain changement vers ta vue, elle se rouvre proprement.

# Arborescence à analyser et valider ou améliorer

Voici une arborescence générale, il faudra évidemment remplacer les noms Addin par Project-Navigator

ProjectAddin.sln
│
└── ProjectAddin
    │   ProjectAddin.csproj
    │   ThisAddIn.cs
    │   ThisAddIn.Designer.cs
    │   RibbonMain.cs
    │   RibbonMain.Designer.cs
    │
    ├── UI
    │   ├── TaskPaneHostControl.cs
    │   ├── TaskPaneHostControl.Designer.cs
    │   └── WebViewBridge.cs
    │
    ├── ProjectInterop
    │   ├── ProjectService.cs
    │   ├── TaskMapper.cs
    │   ├── ResourceMapper.cs
    │   └── EventRouter.cs
    │
    ├── Contracts
    │   ├── RequestMessage.cs
    │   ├── ResponseMessage.cs
    │   ├── EventMessage.cs
    │   └── CommandNames.cs
    │
    ├── WebApp
    │   ├── index.html
    │   ├── css
    │   │   └── app.css
    │   ├── js
    │   │   ├── app.js
    │   │   ├── hostBridge.js
    │   │   └── api.js
    │   └── assets
    │
    ├── Deployment
    │   ├── publish-profile
    │   └── installer-assets
    │
    └── Properties
        └── AssemblyInfo.cs

Responsabilité de chaque fichier:

ThisAddIn.cs
C’est le coeur VSTO. Il initialise :
- Ribbon ;
- task pane ;
- événements Project ;
- cycle de vie du complément.

RibbonMain.cs
Contient :
- bouton “Afficher/Masquer l’application”
- bouton “Paramètres” - optionnel, il se situe aujourd'hui dans l'UI

TaskPaneHostControl.cs
C’est un UserControl WinForms qui héberge WebView2.
Il charge index.html local

WebViewBridge.cs
Traduit les messages :
- JS → C#
- C# → JS

ProjectService.cs
- Encapsule l’accès à MS Project :
- lecture de l’actif ;
- tâches ;
- champs personnalisés.

EventRouter.cs
- Écoute les événements Project et les pousse vers l’UI :
- ouverture de projet ;
- changement de sélection ;
- sauvegarde ;
- recalcul ;
- fermeture.

# Flux de communication
MS Project vers JavaScript

Exemple :
- l’utilisateur change la tâche sélectionnée dans Project
- EventRouter capte l’événement
- le VSTO pousse un événement au WebView
- le frontend met l’écran à jour

Exemple de push natif vers JS
{
  "type": "event",
  "name": "project.selection.changed",
  "payload": {
    "taskId": 42
  }
}

# Synchronisation de la communication

L'add-in doit
- écouter les événements Project,
- pousser les changements vers l’UI web automatiquement,

Project expose bien des événements sur les objets Application et Project, et VSTO permet précisément d’automatiser l’application et d’étendre son interface.

Sync doit être automatique par défaut, mais il faut rajouter un bouton Refresh manuel seulement comme secours, pas comme mécanisme principal.

# Contrat d’API à analyser et valider ou améliorer

Utilise des commandes explicites. Par exemple :

Lecture
- project.info.get
- project.tasks.get
- project.task.getById
- project.resources.get
- project.assignments.get
- project.calendar.get

Écriture
- project.task.update
- project.task.create
- project.task.delete
- project.field.set
- project.resource.update

Navigation / UI
- project.selectTask
- project.view.switch
- taskpane.show
- taskpane.hide

Événements
- project.opened
- project.saved
- project.selection.changed
- project.recalculated

# Mode d’hébergement du frontend

Frontend packagé localement
Le build web est embarqué dans le projet VSTO et chargé localement.

# A NE PAS FAIRE

1) Réécrire toute l’application en WinForms/WPF

2) Chercher un “convertisseur automatique”

3) Tout mettre directement dans ThisAddIn.cs

# Plan de migration en 6 étapes
Étape 1

Créer le projet VSTO Add-in for Project dans Visual Studio. Microsoft a un walkthrough spécifique pour ce type de projet.

Étape 2

Créer un Ribbon minimal :
- bouton Ouvrir/Fermer à ajouter dans l'onglet existant Add-Ins
- bouton Refresh

Étape 3

Créer le Custom Task Pane avec TaskPaneHostControl.

Étape 4

Ajouter WebView2 dans le UserControl, puis charger ton index.html. WebView2 est documenté pour les applis WinForms .NET.

Étape 5

Implémenter le bridge JSON :
- PostWebMessageAsJson
- réception des messages entrants
- dispatch vers ProjectService

Étape 6

Préparer le déploiement :
- ClickOnce pour premiers tests ;
- MSI ensuite pour diffusion plus robuste.