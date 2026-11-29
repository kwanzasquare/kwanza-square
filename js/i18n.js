/* Kwanza Square — English and French.
 *
 * Martin's first launch is a school competition in Côte d'Ivoire, so every
 * word a player sees has a French twin. The English text is the key: the code
 * keeps reading in English, and t() swaps in the French when it is chosen.
 * A missing entry falls back to English rather than to nothing.
 *
 * The page's own fixed words (headings, buttons, hints in index.html) are
 * collected once at start-up and swapped in place, so they need no markup.
 * Anything the game writes later goes through t() where it is written.
 */
(function (KZ) {
  'use strict';

  var NB = ' ';   // French puts a non-breaking space before : ? ! and inside « »

  var FR = {
    // ------------------------------------------------------------- home
    'The African Strategy Game': 'Le jeu de stratégie africain',
    'A mystical African traditional game of wit and strategic thinking. Three squares, twenty-four intersections, nine soldiers a side — and a sacred centre no one may hold.':
      'Un jeu africain traditionnel et mystique de ruse et de stratégie. Trois carrés, vingt-quatre intersections, neuf soldats par camp — et un centre sacré que nul ne peut occuper.',
    'Play': 'Jouer',
    'How to play': 'Comment jouer',
    'Play on TV': 'Jouer sur TV',
    'Rules': 'Règles',
    'Leaderboard': 'Classement',
    'View all': 'Tout voir',
    'Today': 'Jour',
    'Week': 'Semaine',
    'Month': 'Mois',
    'Year': 'Année',
    'All time': 'Total',
    'Kwanza Square board': 'Plateau de Kwanza Square',
    'Leaderboard period': 'Période du classement',
    'Language': 'Langue',

    // ------------------------------------------------------- mode select
    'Local or Global': 'Local ou mondial',
    'Local keeps everything on this phone. Global puts your finished matches on the public leaderboard.':
      'Local garde tout sur ce téléphone. Mondial publie vos matchs terminés au classement public.',
    'Local': 'Local',
    'Nothing leaves this device. No name needed.': 'Rien ne quitte cet appareil. Aucun nom requis.',
    'Global': 'Mondial',
    'Ranked. Your result joins the world leaderboard.': 'Classé. Votre résultat rejoint le classement mondial.',
    'Choose your opponent': 'Choisissez votre adversaire',
    'Pass one device back and forth, or take on the Kwanza AI.':
      'Passez-vous un seul appareil, ou affrontez l’IA Kwanza.',
    'Play the Kwanza AI': 'Jouer contre l’IA Kwanza',
    'You are Gold and open the first round.': 'Vous êtes Or et vous ouvrez la première manche.',
    'Two players, one device': 'Deux joueurs, un appareil',
    'Gold and Black take turns on the same board.': 'Or et Noir jouent à tour de rôle sur le même plateau.',
    'AI strength': 'Niveau de l’IA',
    'Beginner': 'Débutant',
    'Skilled': 'Confirmé',
    'Master': 'Maître',
    'Soldiers': 'Soldats',
    'Gold is yours. Choose the colour for the other side — the strip below shows both on the board\'s own blue and black.':
      'L’or est à vous. Choisissez la couleur de l’autre camp — la bande ci-dessous montre les deux sur le bleu et le noir du plateau.',
    'Gold': 'Or',
    'Black': 'Noir',
    'Silver': 'Argent',
    'Jade': 'Jade',
    'Crimson': 'Carmin',
    'Ivory': 'Ivoire',
    'Onyx': 'Onyx',
    'Match length': 'Durée du match',
    'Best of 3': 'En 3 manches',
    'Quick match': 'Match rapide',
    'Soldiers per side': 'Soldats par camp',
    'Options': 'Options',
    'Sound': 'Son',
    'Tap to confirm': 'Toucher pour confirmer',
    'Turn on “tap to confirm” if you find yourself mis-tapping on a small screen.':
      'Activez «' + NB + 'toucher pour confirmer' + NB + '» si vous touchez souvent à côté sur un petit écran.',
    'Start match': 'Lancer le match',
    'Back': 'Retour',
    '10 leaves only 4 free intersections, so rounds are nearly always decided by trapping rather than by capturing. This was the original count.':
      '10 ne laisse que 4 intersections libres, alors les manches se gagnent presque toujours en bloquant plutôt qu’en capturant. C’était le nombre d’origine.',
    '9 is the standard game. Six free intersections give the board room to breathe, and trios decide rounds instead of just decorating them.':
      '9, c’est le jeu standard. Six intersections libres laissent respirer le plateau, et les trios décident des manches au lieu de simplement les décorer.',
    '8 leaves 8 free intersections — the most open game, with the most room to manoeuvre.':
      '8 laisse 8 intersections libres — le jeu le plus ouvert, avec le plus de place pour manœuvrer.',
    'Beginner never plays to trap you. It chases its own trios, blocks yours only half-heartedly, and makes ordinary mistakes.':
      'Le niveau Débutant ne cherche jamais à vous bloquer. Il poursuit ses propres trios, ne bloque les vôtres qu’à moitié et fait des erreurs ordinaires.',
    'Skilled looks two moves ahead and will take a good block when it sees one — but it does not hunt for the strangle.':
      'Le niveau Confirmé voit deux coups à l’avance et bloque quand il en voit l’occasion — mais il ne cherche pas à vous étrangler.',
    'Master looks four moves ahead and will deliberately close off your last free step to win on “cannot move”. Genuinely hard.':
      'Le niveau Maître voit quatre coups à l’avance et vous ferme exprès votre dernière case libre pour gagner par «' + NB + 'blocage' + NB + '». Vraiment difficile.',
    'Playing as {name}. Finished matches against the AI can be submitted.':
      'Vous jouez sous le nom {name}. Les matchs terminés contre l’IA peuvent être envoyés.',
    'Pick your name on the home screen, or when you submit your first result.':
      'Choisissez votre nom sur l’écran d’accueil, ou en envoyant votre premier résultat.',
    'Nothing is sent anywhere. You can switch to Global at any time.':
      'Rien n’est envoyé nulle part. Vous pouvez passer en Mondial à tout moment.',
    'One round decides the match — about 3 to 5 minutes. Best for a first game, or a short break.':
      'Une seule manche décide du match — environ 3 à 5 minutes. Idéal pour une première partie ou une courte pause.',
    'First to win two rounds, about 8 to 12 minutes. The full game.':
      'Le premier à gagner deux manches, environ 8 à 12 minutes. La partie complète.',

    // ---------------------------------------------------------- tutorial
    'Next': 'Suivant',
    'Finish': 'Terminer',
    'Close': 'Fermer',
    'The three squares': 'Les trois carrés',
    'Kwanza Square is played on three concentric squares — Territory, Strategy and Mastery — with eight intersections each. That is 24 playable points. The medallion at the heart of the board is sacred: no soldier ever stands there.':
      'Kwanza Square se joue sur trois carrés concentriques — Territoire, Stratégie et Maîtrise — de huit intersections chacun. Cela fait 24 points jouables. Le médaillon au cœur du plateau est sacré' + NB + ': aucun soldat ne s’y tient jamais.',
    'The four connectors': 'Les quatre liaisons',
    'Four radial connectors join the squares at north, east, south and west. They are the only way to travel between rings, which makes those four midpoints the most valuable ground on the board.':
      'Quatre liaisons relient les carrés au nord, à l’est, au sud et à l’ouest. Ce sont les seuls passages d’un carré à l’autre, ce qui fait de ces quatre milieux le terrain le plus précieux du plateau.',
    'Phase 1 — placement': 'Phase 1 — placement',
    'Each side places {n} soldiers, one at a time, one per intersection. A placement that would complete a trio is refused — you must choose somewhere else. Nothing scores during placement.':
      'Chaque camp place {n} soldats, un par un, un par intersection. Un placement qui formerait un trio est refusé — il faut choisir ailleurs. Rien ne compte pendant le placement.',
    'Phase 2 — movement': 'Phase 2 — déplacement',
    'Once all {n2} soldiers are down, you move one step along a line to an adjacent free point. Vertical and horizontal only — never diagonal, never skipping — and you may not immediately step back where you came from.':
      'Une fois les {n2} soldats posés, on avance d’un pas le long d’une ligne vers un point libre voisin. Seulement à la verticale et à l’horizontale — jamais en diagonale, jamais en sautant — et on ne peut pas revenir aussitôt d’où l’on vient.',
    'Trios score': 'Les trios marquent',
    'Three of your soldiers in a straight line is a trio. It may run along an edge of any square, or straight down a radial connector. A diagonal is never a trio.':
      'Trois de vos soldats alignés forment un trio. Il peut suivre le côté de n’importe quel carré, ou descendre tout droit une liaison. Une diagonale n’est jamais un trio.',
    'Capture, and the match': 'La prise, et le match',
    'Every trio you complete lets you remove one enemy soldier — any one you like, including a soldier standing inside a trio of its own. A round ends when a side is down to two soldiers, or cannot move. First to two rounds takes the match.':
      'Chaque trio formé vous permet de retirer un soldat ennemi — celui que vous voulez, même un soldat qui fait partie d’un trio. Une manche se termine quand un camp n’a plus que deux soldats, ou ne peut plus bouger. Le premier à deux manches gagne le match.',
    'This is a quick match — one round decides it.': 'C’est un match rapide — une seule manche le décide.',

    // -------------------------------------------------------------- game
    'Place': 'Placer',
    'Move': 'Bouger',
    'Capture': 'Prise',
    'Match': 'Match',
    'Round': 'Manche',
    'Undo': 'Annuler',
    'Confirm': 'Confirmer',
    'Menu': 'Menu',
    'Kwanza AI': 'IA Kwanza',
    'Thinking…': 'Réflexion…',
    'Quick match · one round': 'Match rapide · une manche',
    'Round {n} · best of 3': 'Manche {n} sur 3',
    '{n} to place': '{n} à poser',
    '{n} on board': '{n} sur le plateau',
    '{name} wins the match.': '{name} gagne le match.',
    '{name} wins the match': '{name} gagne le match',
    '{name} takes round {n}.': '{name} remporte la manche {n}.',
    '{name} takes round {n}': '{name} remporte la manche {n}',
    'You take round {n}': 'Vous remportez la manche {n}',
    'Round {n} is drawn.': 'La manche {n} est nulle.',
    'Round {n} is drawn': 'La manche {n} est nulle',
    'Kwanza AI scored a trio — taking one of your soldiers.': 'L’IA Kwanza a formé un trio — elle prend un de vos soldats.',
    '{name} scored — remove any enemy soldier.': '{name} a marqué — retirez un soldat ennemi.',
    '{name}: place a soldier ({n} left).': '{name}' + NB + ': placez un soldat (encore {n}).',
    '{name}: choose a soldier.': '{name}' + NB + ': choisissez un soldat.',
    'Step to a glowing intersection.': 'Avancez vers une intersection lumineuse.',
    '{name}: 1 prisoner': '{name}' + NB + ': 1 prisonnier',
    '{name}: {n} prisoners': '{name}' + NB + ': {n} prisonniers',
    'Take one of your opponent’s soldiers.': 'Prenez un des soldats de votre adversaire.',
    'That intersection is taken.': 'Cette intersection est occupée.',
    'No trios during placement — choose another intersection.': 'Pas de trio pendant le placement — choisissez une autre intersection.',
    'That soldier has nowhere to go.': 'Ce soldat ne peut aller nulle part.',
    'No back-and-forth — that undoes your last move.': 'Pas d’aller-retour — cela annule votre dernier coup.',
    'Only one step, straight along a line.': 'Un seul pas, tout droit le long d’une ligne.',
    'That is not your soldier.': 'Ce n’est pas votre soldat.',

    // ---------------------------------------------------- halftime / round
    'Half time': 'Mi-temps',
    'Play the second half': 'Jouer la seconde mi-temps',
    'Take halftime': 'Faire la pause',
    'The second half': 'La seconde mi-temps',
    'Full time — level': 'Fin du temps réglementaire — égalité',
    'Play extra time': 'Jouer les prolongations',
    'Take a break': 'Faire une pause',
    'Extra time': 'Les prolongations',
    'End of round {n}': 'Fin de la manche {n}',
    'Play round {n}': 'Jouer la manche {n}',
    'Come back later': 'Revenir plus tard',
    'Round {n}': 'Manche {n}',
    '{next} starts on a fresh board, and the score is waiting.': '{next} commence sur un plateau vierge, et le score vous attend.',
    'Give it up': 'Abandonner',
    'Your play so far: <b>{acc}</b> accuracy': 'Votre jeu jusqu’ici' + NB + ': <b>{acc}</b> de précision',
    'The score is kept. Come back in five minutes or five days — {next} starts on a fresh board.':
      'Le score est gardé. Revenez dans cinq minutes ou dans cinq jours — {next} commence sur un plateau vierge.',

    // ------------------------------------------------------------- rules
    'Rules of Kwanza Square': 'Règles de Kwanza Square',
    'The board': 'Le plateau',
    'Three concentric squares — Territory, Strategy, Mastery.': 'Trois carrés concentriques — Territoire, Stratégie, Maîtrise.',
    '24 playable intersections, eight on each square.': '24 intersections jouables, huit sur chaque carré.',
    'Four radial connectors join the squares at north, east, south and west.': 'Quatre liaisons relient les carrés au nord, à l’est, au sud et à l’ouest.',
    'The centre is sacred and can never be played.': 'Le centre est sacré et ne peut jamais être joué.',
    'Each side has {n} soldiers, placed one at a time.': 'Chaque camp a {n} soldats, placés un par un.',
    'One soldier per intersection.': 'Un soldat par intersection.',
    'A placement that would complete a trio is not allowed — choose another intersection.': 'Un placement qui formerait un trio est interdit — choisissez une autre intersection.',
    'Nothing scores in this phase.': 'Rien ne compte pendant cette phase.',
    'Move one step along a line to an adjacent free intersection.': 'Avancez d’un pas le long d’une ligne vers une intersection libre voisine.',
    'Vertical and horizontal only. Never diagonal, never skipping.': 'Seulement à la verticale et à l’horizontale. Jamais en diagonale, jamais en sautant.',
    'You may not immediately move back where you came from.': 'Vous ne pouvez pas revenir aussitôt d’où vous venez.',
    'Scoring and capture': 'Points et prises',
    'Three of your soldiers in a straight line is a trio. Diagonals never count.': 'Trois de vos soldats alignés forment un trio. Les diagonales ne comptent jamais.',
    'A trio lets you remove any one enemy soldier — including one standing inside a trio.': 'Un trio vous permet de retirer n’importe quel soldat ennemi — même un soldat qui fait partie d’un trio.',
    'Winning': 'Gagner',
    'A round ends when a side is down to two soldiers — too few to ever form a trio again.': 'Une manche se termine quand un camp n’a plus que deux soldats — trop peu pour former un trio.',
    'It also ends if a side cannot move.': 'Elle se termine aussi si un camp ne peut plus bouger.',
    'The match is best of three.': 'Le match se joue en trois manches.',
    'Leave the match?': 'Quitter le match' + NB + '?',
    'The current match will be lost.': 'Le match en cours sera perdu.',
    'Stay': 'Rester',
    'Leave': 'Quitter',

    // -------------------------------------------------------- scoreboard
    'Match complete': 'Match terminé',
    'Draw': 'Nul',
    'R{n}': 'M{n}',
    'How the rounds fell': 'Le déroulé des manches',
    'How you played': 'Votre jeu',
    '{name} — how they played': '{name} — son jeu',
    'Your record': 'Votre bilan',
    'Put this on the leaderboard': 'Inscrire ce résultat au classement',
    'Submit result': 'Envoyer le résultat',
    'Your whole game is sent and replayed on the server, which works out the result for itself. Nothing is taken on trust.':
      'Toute votre partie est envoyée et rejouée sur le serveur, qui calcule lui-même le résultat. Rien n’est cru sur parole.',
    'Rematch': 'Revanche',
    'Main menu': 'Menu principal',
    'accuracy': 'de précision',
    'strongest move': 'meilleur coup',
    'real decisions': 'vraies décisions',
    'blunders': 'gaffes',
    'trios scored': 'trios formés',
    'prisoners taken': 'prisonniers faits',
    'soldiers lost': 'soldats perdus',
    'matches': 'matchs',
    'won': 'gagnés',
    'lost': 'perdus',
    'average': 'moyenne',
    'best ever': 'record',
    'best streak': 'meilleure série',
    'Sending the whole game for checking…': 'Envoi de toute la partie pour vérification…',
    'This match was already on the leaderboard.': 'Ce match était déjà au classement.',
    'Verified and recorded — {result}, {acc}% accuracy, {points} points.': 'Vérifié et enregistré — {result}, {acc}' + NB + '% de précision, {points} points.',
    ' You are ranked {rank}.': ' Vous êtes classé {rank}e.',
    'win': 'victoire',
    'loss': 'défaite',
    'draw': 'nul',
    'View leaderboard': 'Voir le classement',
    'Could not reach the leaderboard just now. Your game is safe — try again shortly.':
      'Impossible de joindre le classement pour l’instant. Votre partie est en sécurité — réessayez bientôt.',

    // -------------------------------------------------- grades (grade.js)
    'Masterful. Nearly every move was the strongest available.': 'Magistral. Presque chaque coup était le meilleur possible.',
    'Excellent judgement. You saw the board clearly.': 'Excellent jugement. Vous avez bien lu le plateau.',
    'Strong play with a few missed chances.': 'Bon jeu, avec quelques occasions manquées.',
    'Sound instincts, but several moves gave ground away.': 'De bons réflexes, mais plusieurs coups ont cédé du terrain.',
    'The shape of a plan is there. Watch your opponent\'s trios.': 'L’ébauche d’un plan est là. Surveillez les trios de votre adversaire.',
    'Mostly reacting rather than planning. Try the tutorial.': 'Surtout de la réaction, peu de plan. Essayez le tutoriel.',
    'Not enough real decisions to grade this round.': 'Pas assez de vraies décisions pour noter cette manche.',
    'The Architect': 'L’Architecte',
    'The Patient General': 'Le Général patient',
    'The Field Commander': 'Le Commandant de terrain',
    'The Steady Hand': 'La Main sûre',
    'You find the strongest move more often than anything else in your game.': 'Ce que vous faites le mieux, c’est trouver le meilleur coup.',
    'They find the strongest move more often than anything else in their game.': 'Ce que ce joueur fait le mieux, c’est trouver le meilleur coup.',
    'You rarely throw away the decisions that matter. Mistakes cost you least.': 'Vous gâchez rarement les décisions qui comptent. Les erreurs vous coûtent peu.',
    'They rarely throw away the decisions that matter. Mistakes cost them least.': 'Ce joueur gâche rarement les décisions qui comptent. Les erreurs lui coûtent peu.',
    'You win the exchanges. More soldiers cross to your camp than leave it.': 'Vous gagnez les échanges. Plus de soldats rejoignent votre camp qu’ils n’en partent.',
    'They win the exchanges. More soldiers cross to their camp than leave it.': 'Ce joueur gagne les échanges. Plus de soldats rejoignent son camp qu’ils n’en partent.',
    'You play at your own level match after match, with little between your best and your worst.': 'Vous jouez à votre niveau match après match, avec peu d’écart entre votre meilleur et votre pire.',
    'They play at their own level match after match, with little between their best and their worst.': 'Ce joueur joue à son niveau match après match, avec peu d’écart entre son meilleur et son pire.',

    // ------------------------------------------------- play-style profile
    'Your play': 'Votre jeu',
    '{name}’s play': 'Le jeu de {name}',
    'Still reading your game — {n} more ranked match and this becomes a profile.': 'Nous étudions encore votre jeu — encore {n} match classé et ceci devient un profil.',
    'Still reading your game — {n} more ranked matches and this becomes a profile.': 'Nous étudions encore votre jeu — encore {n} matchs classés et ceci devient un profil.',
    'Still reading their game — {n} more ranked match and this becomes a profile.': 'Nous étudions encore son jeu — encore {n} match classé et ceci devient un profil.',
    'Still reading their game — {n} more ranked matches and this becomes a profile.': 'Nous étudions encore son jeu — encore {n} matchs classés et ceci devient un profil.',
    'Precision': 'Précision',
    'Composure': 'Sang-froid',
    'Dominance': 'Domination',
    'Consistency': 'Régularité',
    'chose the strongest move': 'a choisi le meilleur coup',
    'held up when it mattered': 'a tenu bon quand ça comptait',
    'exchanges that went your way': 'échanges gagnés',
    'exchanges that went their way': 'échanges gagnés',
    'match to match': 'd’un match à l’autre',
    'Read from {n} graded match. Nothing here is guessed — every number is something the game already worked out to score your play.':
      'Tiré de {n} match noté. Rien n’est deviné — chaque chiffre a déjà été calculé par le jeu pour noter votre partie.',
    'Read from {n} graded matches. Nothing here is guessed — every number is something the game already worked out to score your play.':
      'Tiré de {n} matchs notés. Rien n’est deviné — chaque chiffre a déjà été calculé par le jeu pour noter votre partie.',
    'Read from {n} graded match. Nothing here is guessed — every number is something the game already worked out to score their play.':
      'Tiré de {n} match noté. Rien n’est deviné — chaque chiffre a déjà été calculé par le jeu pour noter sa partie.',
    'Read from {n} graded matches. Nothing here is guessed — every number is something the game already worked out to score their play.':
      'Tiré de {n} matchs notés. Rien n’est deviné — chaque chiffre a déjà été calculé par le jeu pour noter sa partie.',
    'Loading their play style…': 'Chargement de son style de jeu…',
    'No ranked matches on record yet.': 'Aucun match classé pour l’instant.',
    'Play-style profiles are not open yet. They arrive shortly.': 'Les profils de jeu ne sont pas encore ouverts. Ils arrivent bientôt.',
    'Could not load their play style just now. Please try again in a moment.': 'Impossible de charger son style de jeu pour l’instant. Réessayez dans un moment.',
    'Play a few ranked matches and your play style appears here.': 'Jouez quelques matchs classés et votre style de jeu apparaîtra ici.',

    // ----------------------------------------------------------- My Team
    'My Team': 'Mon équipe',
    '★ Counts as your star': '★ Compte pour votre étoile',
    'Invited — not played yet': 'Invité — n’a pas encore joué',
    'Not counted as a star': 'Ne compte pas pour une étoile',
    'Joining — {n} of {total} days': 'En route — {n} jours sur {total}',
    'You and everyone you invited, ranked on the {level} board.': 'Vous et tous vos invités, classés au niveau {level}.',
    ' Tap a name to see how they play.': ' Touchez un nom pour voir son style de jeu.',
    'Player': 'Joueur',
    'Nobody has joined through your link yet. The moment somebody does, they appear here, and you can see which of you plays better.':
      'Personne n’a encore rejoint avec votre lien. Dès que quelqu’un le fait, il apparaît ici et vous verrez qui joue le mieux.',
    'A rating appears after three matches on this level, the same rule as the main board.':
      'Une note apparaît après trois matchs à ce niveau, comme au classement principal.',
    'Loading your circle…': 'Chargement de votre équipe…',
    'My invite link': 'Mon lien d’invitation',
    '{team} opens on the device you first played under this name, and once you have a ranked match on record.':
      '{team} s’ouvre sur l’appareil où vous avez joué pour la première fois sous ce nom, une fois que vous avez un match classé.',
    '{team} is not open yet. It arrives shortly.': '{team} n’est pas encore ouvert. Il arrive bientôt.',
    'Could not load your circle just now. Please try again in a moment.': 'Impossible de charger votre équipe pour l’instant. Réessayez dans un moment.',

    // ------------------------------------------------------------ TV
    'Waiting for the phone…': 'En attente du téléphone…',
    'Connected to the television': 'Connecté à la télévision',
    'The board is on the big screen. Keep playing on this phone — every move appears there.':
      'Le plateau est sur le grand écran. Continuez à jouer sur ce téléphone — chaque coup s’y affiche.',
    'Good': 'Bien',
    'Putting the game on your television': 'Mettre le jeu sur votre télévision',
    'This phone can\'t hand the game to a TV by itself — only the phone\'s own screen-sharing can do that. It takes one step:':
      'Ce téléphone ne peut pas envoyer le jeu à une télé tout seul — seul le partage d’écran du téléphone peut le faire. Une seule étape' + NB + ':',
    'Swipe down and tap <strong>Smart View</strong> or <strong>Cast</strong>, then choose your television.':
      'Glissez vers le bas et touchez <strong>Smart View</strong> ou <strong>Caster</strong>, puis choisissez votre télévision.',
    'Swipe down and tap <strong>Screen Mirroring</strong>, then choose your Apple TV.':
      'Glissez vers le bas et touchez <strong>Recopie de l’écran</strong>, puis choisissez votre Apple TV.',
    'A smart TV with a web browser': 'Une télé connectée avec un navigateur',
    'Open <strong>kwanzasquare.com</strong> on the television itself and play from the sofa.':
      'Ouvrez <strong>kwanzasquare.com</strong> sur la télévision elle-même et jouez depuis le canapé.',
    'Once mirroring is on, the board fills the screen on its own.': 'Une fois la recopie lancée, le plateau remplit l’écran tout seul.',

    // ------------------------------------------------------- leaderboard
    'Every match here was replayed and re-proved on the server. Nothing is taken on trust. Tap a name to see how they play — tap your own to open My Team.':
      'Chaque match ici a été rejoué et revérifié sur le serveur. Rien n’est cru sur parole. Touchez un nom pour voir son style de jeu — touchez le vôtre pour ouvrir Mon équipe.',
    'Skill': 'Talent',
    'Loading…': 'Chargement…',
    'No one has qualified for this board yet. Three matches puts you on it.': 'Personne n’est encore qualifié pour ce classement. Trois matchs suffisent pour y entrer.',
    'The leaderboard is not open yet. It arrives shortly.': 'Le classement n’est pas encore ouvert. Il arrive bientôt.',
    'Could not load the leaderboard just now. Please try again in a moment.': 'Impossible de charger le classement pour l’instant. Réessayez dans un moment.',
    'Top players — {level}': 'Meilleurs joueurs — {level}',
    'Example — nobody has qualified yet. Three ranked matches puts a real name here.':
      'Exemple — personne n’est encore qualifié. Trois matchs classés mettent un vrai nom ici.',
    'Example — nobody has qualified in this stretch yet. Three ranked matches puts a real name here.':
      'Exemple — personne n’est encore qualifié sur cette période. Trois matchs classés mettent un vrai nom ici.',
    'Example — the live standings could not be reached just now.': 'Exemple — le classement en direct est injoignable pour l’instant.',
    'Choose your name': 'Choisissez votre nom',
    'and play ranked': 'et jouez classé',
    'Playing as <b>{name}</b>. ': 'Vous jouez sous le nom <b>{name}</b>. ',
    'Beat the Kwanza AI and submit the match.': 'Battez l’IA Kwanza et envoyez le match.',
    'Ranked play is off — switch to Global when you press Play.': 'Le jeu classé est désactivé — passez en Mondial quand vous appuyez sur Jouer.',

    // ------------------------------------------------------- KwanzaStars
    'The second board. This one ranks who brings players in, not who plays best. Tap your own name to see everyone you invited in My Team.':
      'Le second classement. Il récompense ceux qui font venir des joueurs, pas les meilleurs joueurs. Touchez votre nom pour voir tous vos invités dans Mon équipe.',
    'Bronze': 'Bronze',
    'Platinum': 'Platine',
    'Diamond': 'Diamant',
    'Bronze Star': 'Étoile de bronze',
    'Silver Star': 'Étoile d’argent',
    'Gold Star': 'Étoile d’or',
    'Platinum Star': 'Étoile de platine',
    'Diamond Star': 'Étoile de diamant',
    'No star yet': 'Pas encore d’étoile',
    '{n} recruit': '{n} recrue',
    '{n} recruits': '{n} recrues',
    'Your invite link': 'Votre lien d’invitation',
    'Your link is built from your name, so claim one first. It is the same name you appear under on the skill board.':
      'Votre lien est créé à partir de votre nom, alors choisissez-en un d’abord. C’est le même nom que sur le classement Talent.',
    'Anyone who opens this and then plays three matches on three different days counts as one recruit.':
      'Toute personne qui ouvre ce lien puis joue trois matchs sur trois jours différents compte comme une recrue.',
    'Copy link': 'Copier le lien',
    'Copied': 'Copié',
    'Select and copy': 'Sélectionnez et copiez',
    'Copy it by hand': 'Copiez-le à la main',
    '{n} more to {level}.': 'Encore {n} pour {level}.',
    'Every star earned. Nothing above Diamond.': 'Toutes les étoiles gagnées. Rien au-dessus du Diamant.',
    'Invitational': 'Tournoi sur invitation',
    'Three conditions, and you can see which one you are short on.': 'Trois conditions, et vous voyez laquelle il vous manque.',
    'Days played this month': 'Jours joués ce mois-ci',
    'Matches played': 'Matchs joués',
    'Skill rank (top 50)': 'Rang Talent (top 50)',
    'KwanzaStars rank (top 50)': 'Rang KwanzaStars (top 50)',
    'Nobody has earned a recruit yet. The first link shared could put a name here.': 'Personne n’a encore de recrue. Le premier lien partagé pourrait mettre un nom ici.',
    'KwanzaStars is not open yet. It arrives shortly.': 'KwanzaStars n’est pas encore ouvert. Il arrive bientôt.',
    'Could not load KwanzaStars just now. Please try again in a moment.': 'Impossible de charger KwanzaStars pour l’instant. Réessayez dans un moment.',

    // ------------------------------------------------------- name claim
    '3 to 16 letters, numbers or underscores. Accents are welcome — Kouamé, Stéphane.':
      '3 à 16 lettres, chiffres ou tirets bas. Les accents sont les bienvenus — Kouamé, Stéphane.',
    '3 to 16 letters, numbers or underscores.': '3 à 16 lettres, chiffres ou tirets bas.',
    'This is the name that appears on the leaderboard. ': 'C’est le nom qui apparaît au classement. ',
    'No email, no password — the name is all we keep.': 'Ni e-mail, ni mot de passe — nous ne gardons que le nom.',
    'Claim it': 'Le prendre',
    'Checking…': 'Vérification…',
    'That name is taken. Try another.': 'Ce nom est déjà pris. Essayez-en un autre.',

    // ------------------------------------------------------ give up / wait
    'Give up the match?': 'Abandonner le match' + NB + '?',
    'The score is lost and nothing goes to the leaderboard.': 'Le score est perdu et rien ne va au classement.',
    'Keep it': 'Le garder',
    'A match is waiting': 'Un match vous attend',
    '{title} at {a}–{b}. Starting a new match ends it, and nothing is submitted.':
      '{title} à {a}–{b}. Lancer un nouveau match y met fin, et rien n’est envoyé.',
    'Start a new match': 'Lancer un nouveau match',
    'Schools': 'Écoles',
    'Everyone': 'Tout le monde',
    'My school': 'Mon école',
    'Quarter': 'Trimestre',
    'Free agents': 'Agents libres',
    'No school, or not a student': 'Sans école, ou pas élève',
    'Choose your school': 'Choisissez votre école',
    'Your matches count for your school too.': 'Vos matchs comptent aussi pour votre école.',
    'School or town': 'École ou ville',
    'Type your school’s name, or its town.': 'Tapez le nom de votre école, ou sa ville.',
    'No school found. Try a shorter word, or the town.': 'Aucune école trouvée. Essayez un mot plus court, ou la ville.',
    'You can change school three months after you sign up.': 'Vous pourrez changer d’école trois mois après votre inscription.',
    'Not yet': 'Pas encore',
    'You can change school from {date}.': 'Vous pourrez changer d’école à partir du {date}.',
    'Could not save your school just now. Please try again in a moment.': 'Impossible d’enregistrer votre école pour l’instant. Réessayez dans un moment.',
    'My school: <b>{name}</b>': 'Mon école' + NB + ': <b>{name}</b>',
    'Change': 'Changer',
    'No one at your school has qualified yet. Three matches puts you on it.': 'Personne de votre école n’est encore qualifié. Trois matchs suffisent pour y entrer.',
    'No school has a ranked player yet. Three matches puts you and your school on it.': 'Aucune école n’a encore de joueur classé. Trois matchs vous y mettent, vous et votre école.',
    'School vs school is not open yet. It arrives shortly.': 'École contre école n’est pas encore ouvert. Il arrive bientôt.',
    '{n} player': '{n} joueur',
    '{n} players': '{n} joueurs',
    'School vs school': 'École contre école',
    'New players in this period, as a share of each school’s students.': 'Nouveaux joueurs sur la période, en part des élèves de chaque école.',
    'You': 'Vous',
    'Rating': 'Note',
    'Games': 'Parties',
    'Cancel': 'Annuler'
  };

  var DICTS = { fr: FR };
  var KEY = 'kwanza-lang';

  /*
   * Where the visitor is, without asking and without a paid lookup. GitHub
   * Pages passes no country to the page, but every device reports its own
   * time zone, and these zones belong to French-speaking countries. A zone
   * shared with English speakers (Toronto, Zurich, Kigali) is left out, so the
   * browser's own language decides there.
   */
  var FRENCH_ZONES = [
    'Europe/Paris', 'Europe/Brussels', 'Europe/Monaco', 'Europe/Luxembourg',
    'Africa/Abidjan', 'Africa/Dakar', 'Africa/Bamako', 'Africa/Ouagadougou',
    'Africa/Niamey', 'Africa/Conakry', 'Africa/Lome', 'Africa/Porto-Novo',
    'Africa/Douala', 'Africa/Libreville', 'Africa/Brazzaville', 'Africa/Kinshasa',
    'Africa/Lubumbashi', 'Africa/Bangui', 'Africa/Ndjamena', 'Africa/Bujumbura',
    'Africa/Djibouti', 'Africa/Algiers', 'Africa/Tunis', 'Africa/Casablanca',
    'Indian/Antananarivo', 'Indian/Comoro', 'Indian/Reunion', 'Indian/Mayotte',
    'America/Montreal', 'America/Port-au-Prince', 'America/Martinique',
    'America/Guadeloupe', 'America/Cayenne', 'America/Miquelon',
    'Pacific/Noumea', 'Pacific/Tahiti', 'Pacific/Wallis'
  ];

  function zoneIsFrench() {
    try {
      return FRENCH_ZONES.indexOf(Intl.DateTimeFormat().resolvedOptions().timeZone) !== -1;
    } catch (e) { return false; }
  }

  /** ?lang= first, then the player's own choice, then the country, then the browser. */
  function pick() {
    try {
      var q = /[?&]lang=(en|fr)\b/i.exec(location.search);
      if (q) return q[1].toLowerCase();
      var saved = localStorage.getItem(KEY);
      if (saved === 'en' || saved === 'fr') return saved;
    } catch (e) { /* private mode */ }
    if (zoneIsFrench()) return 'fr';
    var nav = (navigator.language || '').toLowerCase();
    return nav.indexOf('fr') === 0 ? 'fr' : 'en';
  }

  var lang = 'en';
  try { lang = pick(); } catch (e) {}
  var listeners = [];

  /** The French (or English) for an English string, with {name} slots filled. */
  function t(text, vars) {
    var dict = DICTS[lang];
    var out = (dict && Object.prototype.hasOwnProperty.call(dict, text)) ? dict[text] : text;
    if (vars) {
      out = out.replace(/\{(\w+)\}/g, function (m, k) {
        return Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : m;
      });
    }
    return out;
  }

  /**
   * The engine writes its round reasons in English, and the server keeps its
   * own copy of the engine, so the engine stays as it is. Its four sentences
   * are recognised here and said again in French.
   */
  function reason(text) {
    if (lang === 'en' || !text) return text;
    var m;
    if ((m = /^(.+) cannot move\.$/.exec(text))) return t(m[1]) + ' ne peut plus bouger.';
    if ((m = /^No capture in (\d+) moves — the round is drawn\.$/.exec(text)))
      return 'Aucune prise en ' + m[1] + ' coups — la manche est nulle.';
    if ((m = /^(.+) has no soldiers left\.$/.exec(text))) return t(m[1]) + ' n’a plus de soldats.';
    if ((m = /^(.+) is down to (one soldier|two soldiers) and can never form a trio again\.$/.exec(text)))
      return t(m[1]) + (m[2] === 'one soldier' ? ' n’a plus qu’un soldat' : ' n’a plus que deux soldats') +
        ' et ne pourra plus jamais former de trio.';
    return text;
  }

  // ------------------------------------------------- the page's own words

  var fixed = [];   // [{node, attr?, en, pad}] collected once from index.html

  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }

  function collect(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      var key = norm(n.nodeValue);
      if (!key || !FR[key]) continue;
      var lead = /^\s*/.exec(n.nodeValue)[0], tail = /\s*$/.exec(n.nodeValue)[0];
      fixed.push({ node: n, en: n.nodeValue, key: key, lead: lead, tail: tail });
    }
    Array.prototype.forEach.call(root.querySelectorAll('[aria-label],[title]'), function (el) {
      ['aria-label', 'title'].forEach(function (a) {
        var v = el.getAttribute(a);
        if (v && FR[norm(v)]) fixed.push({ el: el, attr: a, en: v, key: norm(v) });
      });
    });
  }

  function applyFixed() {
    fixed.forEach(function (f) {
      if (f.attr) { f.el.setAttribute(f.attr, lang === 'en' ? f.en : t(f.key)); return; }
      // The game rewrites some of these nodes later; a node it has replaced is
      // no longer on the page, and is the game's to translate, not this list's.
      if (!f.node.parentNode) return;
      f.node.nodeValue = lang === 'en' ? f.en : f.lead + t(f.key) + f.tail;
    });
    document.documentElement.setAttribute('lang', lang);
    syncSwitches();
  }

  // ------------------------------------------------------- the EN / FR switch

  function syncSwitches() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false');
    });
  }

  /** Two labelled buttons, EN and FR. Any number may sit on the page. */
  function makeSwitch(extraClass) {
    var box = document.createElement('div');
    box.className = 'lang-switch' + (extraClass ? ' ' + extraClass : '');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', lang === 'fr' ? 'Langue' : 'Language');
    [['en', 'EN', 'English'], ['fr', 'FR', 'Français']].forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-btn';
      b.setAttribute('data-lang', o[0]);
      b.setAttribute('lang', o[0]);
      b.setAttribute('title', o[2]);
      b.setAttribute('aria-pressed', o[0] === lang ? 'true' : 'false');
      b.textContent = o[1];
      b.addEventListener('click', function () { set(o[0]); });
      box.appendChild(b);
    });
    return box;
  }

  function set(next) {
    if (next !== 'en' && next !== 'fr') return;
    if (next === lang) { syncSwitches(); return; }
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    applyFixed();
    Array.prototype.forEach.call(document.querySelectorAll('.lang-switch'), function (s) {
      s.setAttribute('aria-label', lang === 'fr' ? 'Langue' : 'Language');
    });
    listeners.forEach(function (fn) { try { fn(lang); } catch (e) { console.warn(e); } });
  }

  /** Called once by the app before it writes anything to the page. */
  function init(root) {
    collect(root || document.body);
    applyFixed();
  }

  KZ.I18n = {
    t: t,
    reason: reason,
    init: init,
    set: set,
    makeSwitch: makeSwitch,
    lang: function () { return lang; },
    onChange: function (fn) { listeners.push(fn); },
    _dict: DICTS
  };
})(window.KZ = window.KZ || {});
