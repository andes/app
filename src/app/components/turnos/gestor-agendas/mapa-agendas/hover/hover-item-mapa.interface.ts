export interface FilaHoverMapa {
    etiqueta: string;
    valor: string;
    icono?: string;
}

export interface ContenidoHoverMapa {
    titulo: string;
    subtitulo?: string;
    filas: FilaHoverMapa[];
}
