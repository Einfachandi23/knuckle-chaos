// Erfolge: definitions, persistent unlock state and a small popup queue
export const ACHIEVEMENTS = [
  // leicht
  { id: 'erste_schelle', tier: 'leicht', name: 'Erste Schelle', desc: 'Verteile deine erste Ohrfeige.' },
  { id: 'nickerchen', tier: 'leicht', name: 'Schönes Nickerchen', desc: 'Besiege einen Gegner mit einer Kopfnuss.' },
  { id: 'einrichtung', tier: 'leicht', name: 'Bitte nicht die Einrichtung', desc: 'Zerstöre zum ersten Mal ein Möbelstück.' },
  { id: 'fallobst', tier: 'leicht', name: 'Fallobst', desc: 'Lass einen Gegner über eine Bananenschale, Pfütze oder Kugel ausrutschen.' },
  { id: 'schwindel', tier: 'leicht', name: 'Schwindelerregend', desc: 'Schelle einen Gegner schwindelig.' },
  { id: 'glupsch', tier: 'leicht', name: 'Glupschaugen', desc: 'Lass mit Kopftreffern 25 Mal Augen aus dem Kopf springen.' },
  { id: 'mundvoll', tier: 'leicht', name: 'Mund zu!', desc: 'Stopf einem Gegner etwas in den Mund (B).' },
  // mittel
  { id: 'hinterlader', tier: 'mittel', name: 'Hinterlader', desc: 'Steck einem Gegner etwas von hinten rein (B).' },
  { id: 'scheibe', tier: 'mittel', name: 'Durchblick', desc: 'Befördere einen Gegner durch eine Glasscheibe.' },
  { id: 'tuer', tier: 'leicht', name: 'Anklopfen ist für Feiglinge', desc: 'Prügle einen Gegner durch eine Schwingtür.' },
  { id: 'spiessbraten', tier: 'schwer', name: 'Spießbraten', desc: 'Stopf einem Gegner vorne UND hinten etwas rein.' },
  { id: 'strike', tier: 'mittel', name: 'Strike!', desc: 'Wirf einen gepackten Gegner in drei andere.' },
  { id: 'eimerkopf', tier: 'leicht', name: 'Blechbirne', desc: 'Setz einem Gegner einen Eimer auf.' },
  { id: 'hutwurf', tier: 'mittel', name: 'Hut ab, Hut auf', desc: 'Wirf einen Hut so, dass er auf einem Kopf landet.' },
  { id: 'hutmacher', tier: 'mittel', name: 'Der verrückte Hutmacher', desc: 'Setz in einer Runde 4 Hüte auf.' },
  { id: 'kronleuchter', tier: 'mittel', name: 'Es werde Licht', desc: 'Lass einen Kronleuchter auf mindestens zwei Gegner krachen.' },
  { id: 'pfannkuchen', tier: 'leicht', name: 'Pfannkuchen', desc: 'Drück einen Gegner platt.' },
  { id: 'fassbowling', tier: 'mittel', name: 'Fass-Strike', desc: 'Kegel mit einem gerollten Fass drei Gegner um.' },
  { id: 'kanone', tier: 'mittel', name: 'Menschliche Kanonenkugel', desc: 'Schieß einen Gegner aus der Schiffskanone.' },
  { id: 'rodeo', tier: 'schwer', name: '8 Sekunden', desc: 'Reite einen Gegner 8 Sekunden lang.' },
  { id: 'domino', tier: 'mittel', name: 'Domino-Day', desc: 'Lass eine Schelle durch vier Köpfe weiterklatschen.' },
  { id: 'ballon', tier: 'mittel', name: 'Luft raus', desc: 'Lass einen aufgeblasenen Gegner davonzischen.' },
  { id: 'karaoke', tier: 'leicht', name: 'Superstar', desc: 'Sing so schief, dass drei Gläser platzen.' },
  { id: 'tresen', tier: 'schwer', name: 'Runter vom Tresen!', desc: 'Hol den Boss mit drei Würfen vom Tresen.' },
  { id: 'opa', tier: 'schwer', name: 'Respekt vor dem Alter', desc: 'Besiege Opa Gustl.' },
  { id: 'bossstopfen', tier: 'schwer', name: 'Russische Puppe', desc: 'Stopf einen besiegten Gegner in einen Boss.' },
  { id: 'buffet', tier: 'mittel', name: 'All you can eat', desc: 'Sieh zu, wie ein Boss jemanden komplett verschlingt.' },
  { id: 'kellner', tier: 'leicht', name: 'Das geht aufs Haus', desc: 'Bring den Kellner mitsamt Tablett zu Fall.' },
  { id: 'metzger', tier: 'mittel', name: 'Wurst-Duell', desc: 'Besiege Metzger Manni und seine Riesensalami.' },
  { id: 'ruelpser', tier: 'leicht', name: 'Kettenrülpser', desc: 'Erlebe eine Rülps-Kette über vier Leute.' },
  { id: 'bierdusche', tier: 'leicht', name: "O'zapft is!", desc: 'Stich ein Fass an und dusch jemanden mit Bier.' },
  { id: 'abrissbirne', tier: 'mittel', name: 'Abrissbirne', desc: 'Häng jemanden auf und schaukle ihn in andere.' },
  { id: 'tischkopf', tier: 'leicht', name: 'Tischmanieren', desc: 'Ramm einen Gegner kopfüber in einen Tisch.' },
  { id: 'schnalz', tier: 'leicht', name: 'Zing!', desc: 'Lass Hosenträger schnalzen.' },
  { id: 'disco', tier: 'mittel', name: 'Disco-Inferno', desc: 'Schaff eine 10er-Combo und starte das Disco-Fieber.' },
  { id: 'sohle', tier: 'leicht', name: 'Sohlenabdruck', desc: 'Wirf jemandem einen Schuh ins Gesicht.' },
  { id: 'pinata', tier: 'schwer', name: 'Piñata-Party', desc: 'Stopf einen Boss mit fünf Sachen voll, bis er platzt.' },
  { id: 'teamwork', tier: 'mittel', name: 'Teamwork', desc: 'Hilf deinem Koop-Partner wieder auf die Beine.' },
  { id: 'tagteam', tier: 'mittel', name: 'Tag-Team', desc: 'Landet im Multiplayer 10 Team-Moves (Doppelschlag oder Festhalten & drauf).' },
  { id: 'highfive', tier: 'leicht', name: 'Gib mir fünf!', desc: 'Klatscht euch im Multiplayer ab (beide H drücken).' },
  { id: 'schockwelle', tier: 'leicht', name: 'Druckwelle', desc: 'Setz die Spezialattacke Schockwelle ein.' },
  { id: 'elektro', tier: 'leicht', name: 'Unter Strom', desc: 'Schock Gegner mit dem Elektroschocker.' },
  { id: 'tuerknall', tier: 'mittel', name: 'Türsteher-Spezial', desc: 'Knall einem eingeklemmten Gegner viermal die Tür an den Kopf.' },
  { id: 'torte', tier: 'leicht', name: 'Tortenschlacht', desc: 'Zerstör die Hochzeitstorte.' },
  { id: 'postbote', tier: 'mittel', name: 'Der Postbote klingelt zweimal', desc: 'Stopf in einer Runde 5 Sachen in Gegner.' },
  { id: 'uppercut_air', tier: 'mittel', name: 'Uppercut Airlines', desc: 'Befördere einen Gegner mit einem Uppercut richtig hoch in die Luft.' },
  { id: 'lava', tier: 'mittel', name: 'Der Boden ist Lava', desc: 'Besiege fünf Gegner, ohne selbst den Boden zu berühren.' },
  { id: 'kochsendung', tier: 'mittel', name: 'Kochsendung abgesetzt', desc: 'Gewinne einen Kampf nur mit Küchengegenständen.' },
  { id: 'nicht_mein_problem', tier: 'mittel', name: 'Nicht mein Problem', desc: 'Löse eine Kettenreaktion aus, die mindestens fünf Gegner umhaut.' },
  { id: 'applaus', tier: 'mittel', name: 'Der Applaus war echt', desc: 'Bring das Publikum zur maximalen Begeisterung.' },
  { id: 'herzlos', tier: 'mittel', name: 'Herzlos', desc: 'Reiß einem Gegner das Herz heraus.' },
  { id: 'konter', tier: 'mittel', name: 'Knochenbrecher', desc: 'Lande einen Knochenbrecher-Konter direkt nach einer Parade.' },
  { id: 'totstellen', tier: 'mittel', name: 'Ich seh dich doch', desc: 'Entlarve einen Gegner, der sich tot stellt.' },
  { id: 'rumpf', tier: 'mittel', name: 'Rumpf-Ballett', desc: 'Sieh einem kopflosen Gegner beim Herumtorkeln zu.' },
  // schwer
  { id: 'ein_mann', tier: 'schwer', name: 'Ein-Mann-Katastrophe', desc: 'Gewinne in der Piratenbucht oder Cantina ohne einen einzigen normalen Faustschlag.' },
  { id: 'unberuehrbar', tier: 'schwer', name: 'Unberührbar', desc: 'Besiege einen Boss, ohne von ihm Schaden zu nehmen.' },
  { id: 'physik', tier: 'schwer', name: 'Physikprüfung bestanden', desc: 'Bring mindestens zehn Gegenstände auf einmal in Bewegung.' },
  { id: 'letzter_gast', tier: 'schwer', name: 'Der letzte Gast', desc: 'Gewinne in einer Bar, ohne eine einzige Flasche zu zerbrechen.' },
  { id: 'kopfnuss_koenig', tier: 'schwer', name: 'Kopfnuss-König', desc: 'Besiege zehn Gegner in einem Level mit Kopfnüssen.' },
  { id: 'rache', tier: 'schwer', name: 'Rache der Einrichtung', desc: 'Lass einen Boss durch die Umgebung besiegen statt durch deine Fäuste.' },
  { id: 'keine_zeugen', tier: 'schwer', name: 'Keine Zeugen', desc: 'Gewinne ein Level, ohne dass ein einziger Gegner flieht.' },
  { id: 'boss_rage', tier: 'schwer', name: 'Wutbürger', desc: 'Besiege einen rasenden Boss.' },
  // geheim
  { id: 'verdient', tier: 'geheim', secret: true, name: 'Er hat’s verdient', desc: 'Besiege jemanden mit einer riesigen Forelle, einem Kissen, einem Gartenzwerg oder einem Gummihuhn.' },
  { id: 'geplant', tier: 'geheim', secret: true, name: 'Das war geplant', desc: 'Gewinne, nachdem du drei Finisher hintereinander verpatzt hast.' },
  { id: 'wahrer_boss', tier: 'geheim', secret: true, name: 'Der wahre Boss', desc: 'Besiege einen Boss mit einem kleinen, völlig unpassenden Gegenstand.' },
  { id: 'kunst', tier: 'geheim', secret: true, name: 'Künstlerische Differenzen', desc: 'Zerdeppere in einem Level mindestens 35 Dinge.' },
  { id: 'favorit', tier: 'geheim', secret: true, name: 'Publikumsfavorit', desc: 'Das Publikum jubelt, obwohl du gerade verloren hast.' },
  { id: 'letzter_atem', tier: 'geheim', secret: true, name: 'Nicht heute', desc: 'Hau einen Gegner mitten in seinem letzten verzweifelten Angriff um.' },
];

const KEY = 'kk_ach';

export class Achievements {
  constructor(hud) {
    this.hud = hud;
    try {
      this.got = JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch {
      this.got = {};
    }
    this.counters = this.got._c || {};
  }
  has(id) {
    return !!this.got[id];
  }
  unlock(id) {
    if (this.got[id]) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    this.got[id] = Date.now();
    this.save();
    this.hud?.achievement(a);
  }
  // lifetime counters (e.g. eyes popped)
  bump(key, n = 1) {
    this.counters[key] = (this.counters[key] || 0) + n;
    this.got._c = this.counters;
    this.save();
    return this.counters[key];
  }
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.got));
    } catch {}
  }
  count() {
    return ACHIEVEMENTS.filter((a) => this.got[a.id]).length;
  }
}
