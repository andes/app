export interface ITipoPrestacion {
    _id?: string;
    id: string;
    conceptId: string;
    term: string;
    fsn: string;
    refsetIds: [];
    semanticTag: string;
    noNominalizada?: boolean;
    agendaDinamica: boolean;
    ambito?: Array<string>;
    queries?: string[];
    auditable?: boolean;
    tiempoVigencia?: number;
    tiempoLimiteRomperValidacion?: number;
    videoConferencia?: boolean;
    color?: string;
    permiteElegirAmbito?: boolean;
}
