import { describe, expect, it } from 'vitest';
import { friendlyError, isGeannuleerd } from './foutmeldingen';

// friendlyError vertaalt technische fouten naar leerlingtaal, met de rauwe
// melding altijd tussen haakjes erachter — die tweede eis is waar het om
// draait: er mag nooit debug-informatie verloren gaan.

describe('friendlyError', () => {
  it('vertaalt een read-timeout naar kabel-advies', () => {
    const melding = friendlyError(new Error('read timeout (wanted 2 bytes)'));
    expect(melding).toContain('Het board reageerde niet op tijd.');
    expect(melding).toContain('(technische info: read timeout (wanted 2 bytes))');
  });

  it('herkent beide timeout-varianten', () => {
    expect(friendlyError(new Error('read timeout (pattern not seen)'))).toContain(
      'Het board reageerde niet op tijd.',
    );
  });

  it('wijst bij not connected naar de verbind-knop', () => {
    expect(friendlyError(new Error('not connected'))).toContain("'Verbind met board'");
  });

  it('matcht not connected alleen als volledige melding', () => {
    // "not connected" ergens middenin een andere fout mag niet die tekst geven
    expect(friendlyError(new Error('device was not connected properly'))).toContain(
      'Er ging iets onverwachts mis.',
    );
  });

  it('herkent library-downloadfouten met wisselende bestandsnamen', () => {
    expect(
      friendlyError(new Error('Kon leaphymicropython/x.py niet ophalen (HTTP 404).')),
    ).toContain('Controleer je internetverbinding');
  });

  it('zegt bij een losgetrokken kabel dat de verbinding wegviel', () => {
    const melding = friendlyError(new Error('disconnected'));
    expect(melding).toContain('De verbinding met het board viel weg.');
    expect(melding).not.toContain('onverwachts');
  });

  it('zegt bij een tweede opdracht dat het board nog bezig is', () => {
    const melding = friendlyError(new Error('board is bezig'));
    expect(melding).toContain('Het board is nog met iets anders bezig.');
    expect(melding).toContain('Stop');
  });

  // De teksten van Chrome bij verbinden. Zonder vertaling stond er "Er ging iets
  // onverwachts mis" bij het meest voorkomende probleem: Thonny heeft het board.
  it('zegt bij een bezette poort dat een ander programma het board heeft', () => {
    const melding = friendlyError(
      new Error("Failed to execute 'open' on 'SerialPort': Failed to open serial port."),
    );
    expect(melding).toContain('Thonny');
    expect(melding).toContain('ander tabblad');
  });

  it('zegt bij een poort die al open staat dat herladen helpt', () => {
    const melding = friendlyError(
      new Error("Failed to execute 'open' on 'SerialPort': The port is already open."),
    );
    expect(melding).toContain('Herlaad de pagina');
  });

  it('valt terug op een algemene melding met de rauwe fout erbij', () => {
    const melding = friendlyError(new Error('iets exotisch'));
    expect(melding).toBe('Er ging iets onverwachts mis. (technische info: iets exotisch)');
  });

  it('kan ook met niet-Error-waarden overweg', () => {
    expect(friendlyError('kapot')).toContain('(technische info: kapot)');
  });
});

describe('isGeannuleerd', () => {
  it('herkent een gesloten poortkiezer aan de naam van de fout', () => {
    const err = new Error(
      "Failed to execute 'requestPort' on 'Serial': No port selected by the user.",
    );
    err.name = 'NotFoundError';
    expect(isGeannuleerd(err)).toBe(true);
  });

  it('noemt een bezette poort geen annulering', () => {
    const err = new Error("Failed to execute 'open' on 'SerialPort': Failed to open serial port.");
    err.name = 'NetworkError';
    expect(isGeannuleerd(err)).toBe(false);
    expect(isGeannuleerd('kapot')).toBe(false);
  });
});
