var bTrelloExporterLoaded = false;
var bExportSubmenuLoaded = false;

console.log('[TrelloExport] Inject script loaded');

function TrelloExportLoader() {
    if (bTrelloExporterLoaded === true) return;
    setTimeout(function() { addExportLink(); }, 500);
}

// Check periodically but don't reset the flag unnecessarily
setInterval(function() {
    // Only try to add if not already loaded
    if (bTrelloExporterLoaded === false) {
        addExportLink();
    }
    // Also check for the export submenu
    checkExportSubmenu();
}, 1000);

if (typeof String.prototype.startsWith != 'function') {
    String.prototype.startsWith = function(str) {
        return this.indexOf(str) === 0;
    };
}

// Add a Export Excel button to the DOM and trigger export if clicked
function addExportLink() {
    
    console.log('[TrelloExport] addExportLink called, loaded=' + bTrelloExporterLoaded);

    if(bTrelloExporterLoaded === true) return;

    // Just mark as loaded since we're now adding the button to the export submenu
    // We don't add it to the main menu anymore
    bTrelloExporterLoaded = true;
    console.log('[TrelloExport] Extension loaded, waiting for export submenu');
}

// Function to check and add button to export submenu
function checkExportSubmenu() {
    // Look for all sections that might be the export submenu
    // We check for multiple possible indicators
    var exportMenu = null;
    
    // Try to find by looking for print icon or common export-related elements
    $('section').each(function() {
        var section = $(this);
        // Check if this section contains buttons with print or export related content
        if (section.find('button').length > 0 && 
            (section.find('svg path[d*="M4 3h12v3h1V3"]').length > 0 || // Print icon path
             section.find('button').text().match(/JSON|CSV|Print|Stampa|Esporta|Imprimir|Imprimer|Drucken|Печать|打印|印刷|列印/i))) {
            // Check if it's not the main menu (which has many more items)
            if (section.find('button').length < 10) {
                exportMenu = section;
                return false; // break the each loop
            }
        }
    });
    
    if (!exportMenu || exportMenu.length === 0) {
        // Also try to find by checking if there's a section that appeared after clicking export
        var allSections = $('section[role="dialog"]');
        if (allSections.length > 1) {
            // Get the last section which is likely the submenu
            exportMenu = allSections.last();
            // Verify it's the right one by checking it has fewer items than main menu
            if (exportMenu.find('button').length > 10) {
                exportMenu = null;
            }
        }
    }
    
    if (!exportMenu || exportMenu.length === 0) {
        // Reset flag if submenu is closed
        if (bExportSubmenuLoaded) {
            console.log('[TrelloExport] Export submenu closed');
            bExportSubmenuLoaded = false;
        }
        return;
    }
    
    if (bExportSubmenuLoaded === true) return;
    
    console.log('[TrelloExport] Found export submenu');
    
    // Remove any existing export buttons in submenu
    exportMenu.find('.trelloexport-submenu').remove();
    
    // Find the list in the submenu
    var submenuList = exportMenu.find('ul').first();
    if (!submenuList || submenuList.length === 0) {
        console.log('[TrelloExport] No list found in export submenu');
        return;
    }
    
    createMenuItem(submenuList);
    
    bExportSubmenuLoaded = true;
    console.log('[TrelloExport] Export button added to submenu');
}

// Adds the TrelloExport item to the submenu. It copies one of Trello's items, because the
// names of their classes change often. Without a model, a plain button is used.
function createMenuItem(submenuList) {
    var model = submenuList.find('li > button:not([disabled])').first().parent();
    var $item = model.length > 0 ? model.clone() : $('<li>').append($('<button>'));
    var $button = $item.children('button');

    // the text is in the innermost element
    var $label = $button;
    while ($label.children().length > 0) $label = $label.children().last();
    $label.text('TrelloExport');

    $button
        .attr({ type: 'button', id: 'TrelloExportSubmenu' })
        .removeAttr('data-testid aria-label')
        .addClass('trelloexport-submenu')
        .click(async function(e) {
            e.preventDefault();
            e.stopPropagation();
            console.log('[TrelloExport] Export button clicked from submenu');
            await TrelloExportOptions();
            return false;
        });

    // next to Trello's own exports, or at the end
    var download = submenuList.find('a[download]').last().closest('li');
    if (download.length > 0) $item.insertAfter(download);
    else $item.appendTo(submenuList);
}

// Start the loader
$(document).ready(function() {
    TrelloExportLoader();
});