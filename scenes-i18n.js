// Texts of the two 3D scenes (gem.js, universe.js) in the shop's nine languages; English fills any gap.
const S = {
en: {
  amethyst: 'Amethyst', explore: 'Explore the gem', inside: 'INSIDE THE GEM', scroll: 'Scroll to enter', swipe: 'Swipe to enter', enter: 'Enter the gem', skip: 'Skip', close: 'Close',
  collect: 'Collect gem', stringIt: 'String it', start: 'Start designing', preview: 'Mix preview', hero: 'Your gem', loading: 'Loading…', noGL: 'This device can’t show the 3D scene – here is the gem as a photo.',
  impH: 'Take it to your design', onlyOne: 'Only this bead', onlyOneP: 'Adds 1 bead to your design', whole: 'Use the whole mix', wholeP: '{n} beads · {v} inside · {p}', wholeNoWrist: '{n} beads · {p} · set your wrist size to fit it',
  addTo: 'Add to my design', addToP: 'Your design keeps all its beads, this one goes at the end', asNew: 'Save as a new design', asNewP: 'Your current design is kept in “My saved designs”', keep: 'Keep my design as it is', go: 'Continue', size: 'Size',
  added: 'Added to your design', started: 'New design started – your old one is in My saved designs',
  universe: 'Crystal Universe', list: 'List', uni: 'Universe', drag: 'Tap a planet to see its bracelet, drag to explore', skipTap: 'Tap to skip', turnHint: 'Drag to turn it, tap a bead to see what it is', aboutStone: 'About this crystal', tap: 'Tap to reveal the bracelet', tapOpen: 'Tap again to open', reset: 'Reset view', zoomIn: 'Zoom in', zoomOut: 'Zoom out', prev: 'Previous', next: 'Next', open: 'Open',
  commDesign: 'COMMUNITY DESIGN', by: 'by {a}', tryOn: 'Try on', remix: 'Remix', shop: 'Shop', back: 'Back', yourRemix: 'Your remix', pickGroup: 'Tap a bead to choose which ones to change', replace: 'Replace {n} beads', swapTo: 'Swap {n} × {a} for {b}', diff: 'Price {d}',
  updated: '{n} beads updated', undo: 'Undo', share: 'Share design', live: 'Your planet is live.', inspired: 'Inspired by {a}’s {n}', inspiredNoA: 'Inspired by {n}', view: 'View design', copy: 'Copy link', copied: 'Link copied', explore2: 'Keep exploring',
  you: 'You', empty: 'No designs here yet.', clear: 'Show all', create: 'Design one', netFail: 'Couldn’t load the designs. Check your connection.', retry: 'Retry', gone: 'This design is no longer available.', sizeNo: 'Not available in {d} mm', same: 'Same bead',
  shopH: 'Your price', shopP: '{n} beads · {p} · strung to your wrist', addCart: 'Add to cart', planets: '{n} designs', noGLu: 'This device can’t show the 3D universe – the list stays.', lowFx: 'Simple view', remixName: '{n} remix'
},
de: {
  amethyst: 'Amethyst', explore: 'Den Kristall erkunden', inside: 'IM INNEREN DES KRISTALLS', scroll: 'Scrollen zum Eintreten', swipe: 'Wischen zum Eintreten', enter: 'In den Kristall', skip: 'Überspringen', close: 'Schließen',
  collect: 'Perle nehmen', stringIt: 'Auffädeln', start: 'Jetzt gestalten', preview: 'Mix-Vorschau', hero: 'Deine Perle', loading: 'Lädt…', noGL: 'Dieses Gerät kann die 3D-Szene nicht zeigen – hier die Perle als Foto.',
  impH: 'Ab in dein Design', onlyOne: 'Nur diese Perle', onlyOneP: 'Fügt 1 Perle zu deinem Design hinzu', whole: 'Den ganzen Mix nehmen', wholeP: '{n} Perlen · innen {v} · {p}', wholeNoWrist: '{n} Perlen · {p} · gib dein Handgelenk an, dann passt er',
  addTo: 'Zu meinem Design hinzufügen', addToP: 'Dein Design behält alle Perlen, diese kommt ans Ende', asNew: 'Als neues Design speichern', asNewP: 'Dein bisheriges Design bleibt unter „Meine gespeicherten Designs“', keep: 'Mein Design so lassen', go: 'Weiter', size: 'Größe',
  added: 'Zu deinem Design hinzugefügt', started: 'Neues Design begonnen – das alte liegt unter Meine gespeicherten Designs',
  universe: 'Kristall-Universum', list: 'Liste', uni: 'Universum', drag: 'Tippe auf einen Planeten und sieh sein Armband, ziehe zum Erkunden', skipTap: 'Tippen zum Überspringen', turnHint: 'Zieh, um es zu drehen. Tippe auf eine Perle, um sie kennenzulernen', aboutStone: 'Mehr über diesen Kristall', tap: 'Tippen, um das Armband zu zeigen', tapOpen: 'Noch einmal tippen zum Öffnen', reset: 'Ansicht zurücksetzen', zoomIn: 'Vergrößern', zoomOut: 'Verkleinern', prev: 'Vorheriges', next: 'Nächstes', open: 'Öffnen',
  commDesign: 'COMMUNITY-DESIGN', by: 'von {a}', tryOn: 'Anprobieren', remix: 'Remix', shop: 'Kaufen', back: 'Zurück', yourRemix: 'Dein Remix', pickGroup: 'Tippe eine Perle an, um zu wählen, welche du änderst', replace: '{n} Perlen ersetzen', swapTo: '{n} × {a} gegen {b}', diff: 'Preis {d}',
  updated: '{n} Perlen geändert', undo: 'Rückgängig', share: 'Design teilen', live: 'Dein Planet ist online.', inspired: 'Inspiriert von {a}s {n}', inspiredNoA: 'Inspiriert von {n}', view: 'Design ansehen', copy: 'Link kopieren', copied: 'Link kopiert', explore2: 'Weiter erkunden',
  you: 'Du', empty: 'Hier gibt es noch keine Designs.', clear: 'Alle zeigen', create: 'Eins gestalten', netFail: 'Designs konnten nicht geladen werden. Prüfe deine Verbindung.', retry: 'Erneut versuchen', gone: 'Dieses Design ist nicht mehr verfügbar.', sizeNo: 'Nicht in {d} mm erhältlich', same: 'Gleiche Perle',
  shopH: 'Dein Preis', shopP: '{n} Perlen · {p} · auf dein Handgelenk gefädelt', addCart: 'In den Warenkorb', planets: '{n} Designs', noGLu: 'Dieses Gerät kann das 3D-Universum nicht zeigen – die Liste bleibt.', lowFx: 'Einfache Ansicht', remixName: '{n} Remix'
},
zh: {
  amethyst: '紫水晶', explore: '走进水晶', inside: '走进水晶内部', scroll: '滑动进入', swipe: '滑动进入', enter: '进入水晶', skip: '跳过', close: '关闭',
  collect: '收下这颗珠子', stringIt: '串成手链', start: '开始设计', preview: '搭配预览', hero: '你收下的珠子', loading: '加载中…', noGL: '这台设备显示不了 3D 场景，先看看这颗珠子的照片。',
  impH: '带进你的设计', onlyOne: '只加入这颗', onlyOneP: '在你的设计里加 1 颗', whole: '使用整串搭配', wholeP: '{n} 颗 · 净手围约 {v} · {p}', wholeNoWrist: '{n} 颗 · {p} · 设置手围后会按手围调整',
  addTo: '加入现有设计', addToP: '原设计的珠子都保留，这颗加在最后', asNew: '另存为新设计', asNewP: '当前设计会保存在「我保存的设计」里', keep: '保持原设计不变', go: '确定', size: '尺寸',
  added: '已加入你的设计', started: '已开始新设计，原设计在「我保存的设计」里',
  universe: '水晶宇宙', list: '列表', uni: '宇宙', drag: '点一颗星球，看它变成手链；拖动可以探索', skipTap: '轻点跳过', turnHint: '拖动可以转手链，点珠子看介绍', aboutStone: '了解这种水晶', tap: '轻点查看手链', tapOpen: '再点一次打开', reset: '复位视角', zoomIn: '放大', zoomOut: '缩小', prev: '上一个', next: '下一个', open: '打开',
  commDesign: '社区设计', by: '作者 {a}', tryOn: '试戴', remix: '改款', shop: '查看购买选项', back: '返回', yourRemix: '我的改款', pickGroup: '点一颗珠子，选择要换哪一组', replace: '替换 {n} 颗', swapTo: '把 {n} 颗{a}换成{b}', diff: '差价 {d}',
  updated: '已替换 {n} 颗', undo: '撤销', share: '发布设计', live: '你的星球上线了。', inspired: '灵感来自 {a} 的「{n}」', inspiredNoA: '灵感来自「{n}」', view: '查看作品', copy: '复制链接', copied: '链接已复制', explore2: '继续探索',
  you: '你', empty: '这里还没有设计。', clear: '显示全部', create: '去设计一条', netFail: '设计没加载出来，请检查网络。', retry: '重试', gone: '这个设计已经不存在了。', sizeNo: '没有 {d} mm 的', same: '同一款',
  shopH: '你的价格', shopP: '{n} 颗 · {p} · 按你的手围串好', addCart: '加入购物车', planets: '{n} 个设计', noGLu: '此设备无法显示 3D 宇宙，继续用列表浏览吧。', lowFx: '简洁视图', remixName: '{n} 改款'
},
fr: {
  amethyst: 'Améthyste', explore: 'Explorer la pierre', inside: 'AU CŒUR DE LA PIERRE', scroll: 'Fais défiler pour entrer', swipe: 'Glisse pour entrer', enter: 'Entrer dans la pierre', skip: 'Passer', close: 'Fermer',
  collect: 'Prendre la perle', stringIt: 'Enfiler', start: 'Commencer', preview: 'Aperçu du mix', hero: 'Ta perle', loading: 'Chargement…', noGL: 'Cet appareil ne peut pas afficher la scène 3D – voici la perle en photo.',
  impH: 'Dans ta création', onlyOne: 'Seulement cette perle', onlyOneP: 'Ajoute 1 perle à ta création', whole: 'Prendre tout le mix', wholeP: '{n} perles · intérieur {v} · {p}', wholeNoWrist: '{n} perles · {p} · indique ton poignet pour l’ajuster',
  addTo: 'Ajouter à ma création', addToP: 'Ta création garde toutes ses perles, celle-ci va à la fin', asNew: 'Enregistrer comme nouvelle création', asNewP: 'Ta création actuelle reste dans « Mes créations enregistrées »', keep: 'Garder ma création telle quelle', go: 'Continuer', size: 'Taille',
  added: 'Ajoutée à ta création', started: 'Nouvelle création – l’ancienne est dans Mes créations enregistrées',
  universe: 'Univers de cristal', list: 'Liste', uni: 'Univers', drag: 'Touche une planète pour voir son bracelet, fais glisser pour explorer', skipTap: 'Touche pour passer', turnHint: 'Fais glisser pour le tourner, touche une perle pour la découvrir', aboutStone: 'À propos de ce cristal', tap: 'Touche pour révéler le bracelet', tapOpen: 'Touche encore pour ouvrir', reset: 'Réinitialiser la vue', zoomIn: 'Zoomer', zoomOut: 'Dézoomer', prev: 'Précédent', next: 'Suivant', open: 'Ouvrir',
  commDesign: 'CRÉATION DE LA COMMUNAUTÉ', by: 'par {a}', tryOn: 'Essayer', remix: 'Remix', shop: 'Acheter', back: 'Retour', yourRemix: 'Ton remix', pickGroup: 'Touche une perle pour choisir celles à changer', replace: 'Remplacer {n} perles', swapTo: '{n} × {a} contre {b}', diff: 'Prix {d}',
  updated: '{n} perles changées', undo: 'Annuler', share: 'Partager la création', live: 'Ta planète est en ligne.', inspired: 'Inspiré de « {n} » de {a}', inspiredNoA: 'Inspiré de « {n} »', view: 'Voir la création', copy: 'Copier le lien', copied: 'Lien copié', explore2: 'Continuer à explorer',
  you: 'Toi', empty: 'Aucune création ici pour l’instant.', clear: 'Tout afficher', create: 'En créer une', netFail: 'Impossible de charger les créations. Vérifie ta connexion.', retry: 'Réessayer', gone: 'Cette création n’est plus disponible.', sizeNo: 'Pas disponible en {d} mm', same: 'Même perle',
  shopH: 'Ton prix', shopP: '{n} perles · {p} · à la taille de ton poignet', addCart: 'Au panier', planets: '{n} créations', noGLu: 'Cet appareil ne peut pas afficher l’univers 3D – la liste reste affichée.', lowFx: 'Vue simple', remixName: '{n} remix'
},
it: {
  amethyst: 'Ametista', explore: 'Esplora la pietra', inside: 'DENTRO LA PIETRA', scroll: 'Scorri per entrare', swipe: 'Scorri per entrare', enter: 'Entra nella pietra', skip: 'Salta', close: 'Chiudi',
  collect: 'Prendi la perla', stringIt: 'Infila', start: 'Inizia a creare', preview: 'Anteprima del mix', hero: 'La tua perla', loading: 'Caricamento…', noGL: 'Questo dispositivo non può mostrare la scena 3D – ecco la perla in foto.',
  impH: 'Nel tuo design', onlyOne: 'Solo questa perla', onlyOneP: 'Aggiunge 1 perla al tuo design', whole: 'Usa tutto il mix', wholeP: '{n} perle · interno {v} · {p}', wholeNoWrist: '{n} perle · {p} · indica il polso per adattarlo',
  addTo: 'Aggiungi al mio design', addToP: 'Il tuo design tiene tutte le perle, questa va in fondo', asNew: 'Salva come nuovo design', asNewP: 'Il design attuale resta in “I miei design salvati”', keep: 'Lascia il mio design così', go: 'Continua', size: 'Misura',
  added: 'Aggiunta al tuo design', started: 'Nuovo design iniziato – il vecchio è in I miei design salvati',
  universe: 'Universo di cristallo', list: 'Lista', uni: 'Universo', drag: 'Tocca un pianeta per vedere il bracciale, trascina per esplorare', skipTap: 'Tocca per saltare', turnHint: 'Trascina per girarlo, tocca una perla per scoprirla', aboutStone: 'Scopri questo cristallo', tap: 'Tocca per scoprire il bracciale', tapOpen: 'Tocca ancora per aprire', reset: 'Ripristina vista', zoomIn: 'Ingrandisci', zoomOut: 'Riduci', prev: 'Precedente', next: 'Successivo', open: 'Apri',
  commDesign: 'DESIGN DELLA COMMUNITY', by: 'di {a}', tryOn: 'Prova', remix: 'Remix', shop: 'Acquista', back: 'Indietro', yourRemix: 'Il tuo remix', pickGroup: 'Tocca una perla per scegliere quali cambiare', replace: 'Sostituisci {n} perle', swapTo: '{n} × {a} con {b}', diff: 'Prezzo {d}',
  updated: '{n} perle cambiate', undo: 'Annulla', share: 'Condividi il design', live: 'Il tuo pianeta è online.', inspired: 'Ispirato a “{n}” di {a}', inspiredNoA: 'Ispirato a “{n}”', view: 'Vedi il design', copy: 'Copia link', copied: 'Link copiato', explore2: 'Continua a esplorare',
  you: 'Tu', empty: 'Ancora nessun design qui.', clear: 'Mostra tutti', create: 'Creane uno', netFail: 'Impossibile caricare i design. Controlla la connessione.', retry: 'Riprova', gone: 'Questo design non è più disponibile.', sizeNo: 'Non disponibile in {d} mm', same: 'Stessa perla',
  shopH: 'Il tuo prezzo', shopP: '{n} perle · {p} · sulla misura del tuo polso', addCart: 'Nel carrello', planets: '{n} design', noGLu: 'Questo dispositivo non può mostrare l’universo 3D: resta la lista.', lowFx: 'Vista semplice', remixName: '{n} remix'
},
es: {
  amethyst: 'Amatista', explore: 'Explora la piedra', inside: 'DENTRO DE LA PIEDRA', scroll: 'Desplázate para entrar', swipe: 'Desliza para entrar', enter: 'Entrar en la piedra', skip: 'Saltar', close: 'Cerrar',
  collect: 'Coger la cuenta', stringIt: 'Ensartar', start: 'Empezar a diseñar', preview: 'Vista previa del mix', hero: 'Tu cuenta', loading: 'Cargando…', noGL: 'Este dispositivo no puede mostrar la escena 3D – aquí tienes la cuenta en foto.',
  impH: 'A tu diseño', onlyOne: 'Solo esta cuenta', onlyOneP: 'Añade 1 cuenta a tu diseño', whole: 'Usar todo el mix', wholeP: '{n} cuentas · interior {v} · {p}', wholeNoWrist: '{n} cuentas · {p} · indica tu muñeca para ajustarlo',
  addTo: 'Añadir a mi diseño', addToP: 'Tu diseño conserva todas sus cuentas, esta va al final', asNew: 'Guardar como diseño nuevo', asNewP: 'Tu diseño actual queda en «Mis diseños guardados»', keep: 'Dejar mi diseño como está', go: 'Continuar', size: 'Tamaño',
  added: 'Añadida a tu diseño', started: 'Diseño nuevo empezado – el anterior está en Mis diseños guardados',
  universe: 'Universo de cristal', list: 'Lista', uni: 'Universo', drag: 'Toca un planeta para ver su pulsera, arrastra para explorar', skipTap: 'Toca para saltar', turnHint: 'Arrastra para girarla, toca una cuenta para conocerla', aboutStone: 'Sobre este cristal', tap: 'Toca para descubrir la pulsera', tapOpen: 'Toca otra vez para abrir', reset: 'Restablecer vista', zoomIn: 'Acercar', zoomOut: 'Alejar', prev: 'Anterior', next: 'Siguiente', open: 'Abrir',
  commDesign: 'DISEÑO DE LA COMUNIDAD', by: 'de {a}', tryOn: 'Probar', remix: 'Remix', shop: 'Comprar', back: 'Atrás', yourRemix: 'Tu remix', pickGroup: 'Toca una cuenta para elegir cuáles cambiar', replace: 'Cambiar {n} cuentas', swapTo: '{n} × {a} por {b}', diff: 'Precio {d}',
  updated: '{n} cuentas cambiadas', undo: 'Deshacer', share: 'Compartir diseño', live: 'Tu planeta está en línea.', inspired: 'Inspirado en «{n}» de {a}', inspiredNoA: 'Inspirado en «{n}»', view: 'Ver diseño', copy: 'Copiar enlace', copied: 'Enlace copiado', explore2: 'Seguir explorando',
  you: 'Tú', empty: 'Aún no hay diseños aquí.', clear: 'Mostrar todos', create: 'Diseñar uno', netFail: 'No se pudieron cargar los diseños. Revisa tu conexión.', retry: 'Reintentar', gone: 'Este diseño ya no está disponible.', sizeNo: 'No disponible en {d} mm', same: 'Misma cuenta',
  shopH: 'Tu precio', shopP: '{n} cuentas · {p} · ensartada a tu muñeca', addCart: 'Al carrito', planets: '{n} diseños', noGLu: 'Este dispositivo no puede mostrar el universo 3D; se mantiene la lista.', lowFx: 'Vista simple', remixName: '{n} remix'
},
pl: {
  amethyst: 'Ametyst', explore: 'Odkryj kamień', inside: 'WNĘTRZE KAMIENIA', scroll: 'Przewiń, by wejść', swipe: 'Przesuń, by wejść', enter: 'Wejdź do kamienia', skip: 'Pomiń', close: 'Zamknij',
  collect: 'Weź koralik', stringIt: 'Nawlecz', start: 'Zacznij projektować', preview: 'Podgląd mixu', hero: 'Twój koralik', loading: 'Ładowanie…', noGL: 'To urządzenie nie wyświetli sceny 3D – oto koralik na zdjęciu.',
  impH: 'Do Twojego projektu', onlyOne: 'Tylko ten koralik', onlyOneP: 'Dodaje 1 koralik do projektu', whole: 'Użyj całego mixu', wholeP: 'Koralików: {n} · wewnątrz {v} · {p}', wholeNoWrist: 'Koralików: {n} · {p} · podaj nadgarstek, by dopasować',
  addTo: 'Dodaj do mojego projektu', addToP: 'Projekt zachowa wszystkie koraliki, ten trafi na koniec', asNew: 'Zapisz jako nowy projekt', asNewP: 'Obecny projekt zostanie w „Moich zapisanych projektach”', keep: 'Zostaw mój projekt bez zmian', go: 'Dalej', size: 'Rozmiar',
  added: 'Dodano do projektu', started: 'Zaczęto nowy projekt – poprzedni jest w Moich zapisanych projektach',
  universe: 'Kryształowy wszechświat', list: 'Lista', uni: 'Wszechświat', drag: 'Dotknij planety, by zobaczyć bransoletkę, przeciągnij, by odkrywać', skipTap: 'Dotknij, by pominąć', turnHint: 'Przeciągnij, by ją obrócić, dotknij koralika, by go poznać', aboutStone: 'O tym krysztale', tap: 'Dotknij, by odsłonić bransoletkę', tapOpen: 'Dotknij ponownie, by otworzyć', reset: 'Resetuj widok', zoomIn: 'Przybliż', zoomOut: 'Oddal', prev: 'Poprzedni', next: 'Następny', open: 'Otwórz',
  commDesign: 'PROJEKT SPOŁECZNOŚCI', by: 'autor: {a}', tryOn: 'Przymierz', remix: 'Remiks', shop: 'Kup', back: 'Wstecz', yourRemix: 'Twój remiks', pickGroup: 'Dotknij koralika, by wybrać, które zmienić', replace: 'Zamień koraliki: {n}', swapTo: '{n} × {a} na {b}', diff: 'Cena {d}',
  updated: 'Zmieniono koraliki: {n}', undo: 'Cofnij', share: 'Udostępnij projekt', live: 'Twoja planeta jest online.', inspired: 'Inspirowane „{n}” – {a}', inspiredNoA: 'Inspirowane „{n}”', view: 'Zobacz projekt', copy: 'Kopiuj link', copied: 'Link skopiowany', explore2: 'Odkrywaj dalej',
  you: 'Ty', empty: 'Nie ma tu jeszcze projektów.', clear: 'Pokaż wszystkie', create: 'Zaprojektuj', netFail: 'Nie udało się wczytać projektów. Sprawdź połączenie.', retry: 'Spróbuj ponownie', gone: 'Ten projekt nie jest już dostępny.', sizeNo: 'Niedostępny w {d} mm', same: 'Ten sam koralik',
  shopH: 'Twoja cena', shopP: 'Koralików: {n} · {p} · na Twój nadgarstek', addCart: 'Do koszyka', planets: 'Projekty: {n}', noGLu: 'To urządzenie nie wyświetli wszechświata 3D – zostaje lista.', lowFx: 'Prosty widok', remixName: '{n} remiks'
},
ru: {
  amethyst: 'Аметист', explore: 'Заглянуть в кристалл', inside: 'ВНУТРИ КРИСТАЛЛА', scroll: 'Прокрути, чтобы войти', swipe: 'Проведи, чтобы войти', enter: 'Войти в кристалл', skip: 'Пропустить', close: 'Закрыть',
  collect: 'Взять бусину', stringIt: 'Нанизать', start: 'Начать', preview: 'Предпросмотр микса', hero: 'Твоя бусина', loading: 'Загрузка…', noGL: 'Это устройство не может показать 3D-сцену – вот бусина на фото.',
  impH: 'В твой дизайн', onlyOne: 'Только эту бусину', onlyOneP: 'Добавит 1 бусину в дизайн', whole: 'Взять весь микс', wholeP: 'Бусин: {n} · внутри {v} · {p}', wholeNoWrist: 'Бусин: {n} · {p} · укажи запястье, чтобы подогнать',
  addTo: 'Добавить в мой дизайн', addToP: 'В дизайне останутся все бусины, эта встанет в конец', asNew: 'Сохранить как новый дизайн', asNewP: 'Текущий дизайн останется в «Моих сохранённых дизайнах»', keep: 'Оставить мой дизайн как есть', go: 'Далее', size: 'Размер',
  added: 'Добавлено в дизайн', started: 'Начат новый дизайн – прежний в «Моих сохранённых дизайнах»',
  universe: 'Кристальная вселенная', list: 'Список', uni: 'Вселенная', drag: 'Коснись планеты, чтобы увидеть браслет, тяни, чтобы исследовать', skipTap: 'Коснись, чтобы пропустить', turnHint: 'Тяни, чтобы повернуть; коснись бусины, чтобы узнать о ней', aboutStone: 'Об этом кристалле', tap: 'Коснись, чтобы раскрыть браслет', tapOpen: 'Коснись ещё раз, чтобы открыть', reset: 'Сбросить вид', zoomIn: 'Приблизить', zoomOut: 'Отдалить', prev: 'Предыдущий', next: 'Следующий', open: 'Открыть',
  commDesign: 'ДИЗАЙН СООБЩЕСТВА', by: 'автор: {a}', tryOn: 'Примерить', remix: 'Ремикс', shop: 'Купить', back: 'Назад', yourRemix: 'Твой ремикс', pickGroup: 'Коснись бусины, чтобы выбрать, какие менять', replace: 'Заменить бусины: {n}', swapTo: '{n} × {a} на {b}', diff: 'Цена {d}',
  updated: 'Заменено бусин: {n}', undo: 'Отменить', share: 'Опубликовать', live: 'Твоя планета в сети.', inspired: 'По мотивам «{n}» – {a}', inspiredNoA: 'По мотивам «{n}»', view: 'Смотреть дизайн', copy: 'Скопировать ссылку', copied: 'Ссылка скопирована', explore2: 'Исследовать дальше',
  you: 'Ты', empty: 'Здесь пока нет дизайнов.', clear: 'Показать все', create: 'Создать', netFail: 'Не удалось загрузить дизайны. Проверь подключение.', retry: 'Повторить', gone: 'Этот дизайн больше недоступен.', sizeNo: 'Нет в размере {d} мм', same: 'Та же бусина',
  shopH: 'Твоя цена', shopP: 'Бусин: {n} · {p} · под твоё запястье', addCart: 'В корзину', planets: 'Дизайнов: {n}', noGLu: 'Это устройство не может показать 3D-вселенную – остаётся список.', lowFx: 'Простой вид', remixName: '{n} ремикс'
},
uk: {
  amethyst: 'Аметист', explore: 'Зазирнути в кристал', inside: 'ВСЕРЕДИНІ КРИСТАЛА', scroll: 'Прокрути, щоб увійти', swipe: 'Проведи, щоб увійти', enter: 'Увійти в кристал', skip: 'Пропустити', close: 'Закрити',
  collect: 'Взяти намистину', stringIt: 'Нанизати', start: 'Почати', preview: 'Попередній перегляд міксу', hero: 'Твоя намистина', loading: 'Завантаження…', noGL: 'Цей пристрій не може показати 3D-сцену – ось намистина на фото.',
  impH: 'У твій дизайн', onlyOne: 'Лише цю намистину', onlyOneP: 'Додасть 1 намистину в дизайн', whole: 'Взяти весь мікс', wholeP: 'Намистин: {n} · всередині {v} · {p}', wholeNoWrist: 'Намистин: {n} · {p} · вкажи зап’ястя, щоб підігнати',
  addTo: 'Додати до мого дизайну', addToP: 'У дизайні залишаться всі намистини, ця стане в кінець', asNew: 'Зберегти як новий дизайн', asNewP: 'Поточний дизайн залишиться в «Моїх збережених дизайнах»', keep: 'Залишити мій дизайн як є', go: 'Далі', size: 'Розмір',
  added: 'Додано до дизайну', started: 'Почато новий дизайн – попередній у «Моїх збережених дизайнах»',
  universe: 'Кришталевий всесвіт', list: 'Список', uni: 'Всесвіт', drag: 'Торкнись планети, щоб побачити браслет, тягни, щоб досліджувати', skipTap: 'Торкнись, щоб пропустити', turnHint: 'Тягни, щоб повернути; торкнись намистини, щоб дізнатися про неї', aboutStone: 'Про цей кристал', tap: 'Торкнись, щоб розкрити браслет', tapOpen: 'Торкнись ще раз, щоб відкрити', reset: 'Скинути вигляд', zoomIn: 'Наблизити', zoomOut: 'Віддалити', prev: 'Попередній', next: 'Наступний', open: 'Відкрити',
  commDesign: 'ДИЗАЙН СПІЛЬНОТИ', by: 'автор: {a}', tryOn: 'Приміряти', remix: 'Ремікс', shop: 'Купити', back: 'Назад', yourRemix: 'Твій ремікс', pickGroup: 'Торкнись намистини, щоб вибрати, які змінити', replace: 'Замінити намистини: {n}', swapTo: '{n} × {a} на {b}', diff: 'Ціна {d}',
  updated: 'Замінено намистин: {n}', undo: 'Скасувати', share: 'Опублікувати', live: 'Твоя планета в мережі.', inspired: 'За мотивами «{n}» – {a}', inspiredNoA: 'За мотивами «{n}»', view: 'Дивитися дизайн', copy: 'Скопіювати посилання', copied: 'Посилання скопійовано', explore2: 'Досліджувати далі',
  you: 'Ти', empty: 'Тут поки немає дизайнів.', clear: 'Показати всі', create: 'Створити', netFail: 'Не вдалося завантажити дизайни. Перевір з’єднання.', retry: 'Повторити', gone: 'Цей дизайн більше недоступний.', sizeNo: 'Немає в розмірі {d} мм', same: 'Та сама намистина',
  shopH: 'Твоя ціна', shopP: 'Намистин: {n} · {p} · під твоє зап’ястя', addCart: 'У кошик', planets: 'Дизайнів: {n}', noGLu: 'Цей пристрій не може показати 3D-всесвіт – залишається список.', lowFx: 'Простий вигляд', remixName: '{n} ремікс'
}};
export function T(lang, k, o) {
  let s = (S[lang] && S[lang][k]) ?? S.en[k] ?? k;
  if (o) for (const x in o) s = s.split('{' + x + '}').join(o[x]);
  return s;
}
export const has = l => !!S[l];
