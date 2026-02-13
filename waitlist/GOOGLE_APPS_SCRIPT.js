// ============================================================
// Google Apps Script para recibir datos de la waitlist
// ============================================================
//
// INSTRUCCIONES DE SETUP:
//
// 1. Crea un Google Sheet nuevo (o usa uno existente)
//    - Agrega headers en la fila 1: "Email" (A1), "Nombre" (B1), "Fecha" (C1)
//
// 2. Abrilo y anda a Extensions > Apps Script
//
// 3. Borra el contenido del editor y pega este codigo completo
//
// 4. Guarda el proyecto (Ctrl+S / Cmd+S)
//
// 5. Click en "Deploy" > "New deployment"
//    - Tipo: "Web app"
//    - Execute as: "Me"
//    - Who has access: "Anyone"
//    - Click "Deploy"
//
// 6. Autoriza la app cuando te lo pida (va a pedir permisos
//    para acceder al spreadsheet)
//
// 7. Copia la URL del deployment (algo como:
//    https://script.google.com/macros/s/XXXXXXX/exec)
//
// 8. Pega esa URL en waitlist/index.html donde dice:
//    const APPS_SCRIPT_URL = 'TU_URL_ACA';
//
// ============================================================

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var data = JSON.parse(e.postData.contents);

    var email = data.email || '';
    var name = data.user_name || '';
    var timestamp = new Date().toISOString();

    // Append row: Email, Name, Timestamp
    sheet.appendRow([email, name, timestamp]);

    return ContentService.createTextOutput(
      JSON.stringify({ result: 'success' })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(
      JSON.stringify({ result: 'error', message: error.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

// Required for CORS preflight (though no-cors mode is used on the client)
function doGet(e) {
  return ContentService.createTextOutput(
    JSON.stringify({ status: 'Waitlist API is running' })
  ).setMimeType(ContentService.MimeType.JSON);
}
