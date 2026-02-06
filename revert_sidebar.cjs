const fs = require('fs');
let c = fs.readFileSync('style.css', 'utf8');

const regex = /\.mobile-only-btn\s*\{\s*display:\s*none;\s*\}[\s\S]*?@media\s*\(min-width:\s*1025px\)\s*\{[\s\S]*?\}\s*@media\s*\(max-width:\s*1024px\)\s*\{[\s\S]*?\}\s*\s*\/*\s*Ensure\s*toggle\s*button\s*is\s*visible\s*\*\/[\s\S]*?\#sidebar-toggle\s*\{[\s\S]*?\}/g;

const originalStyles = `
.mobile-only-btn {
    display: flex;
}

@media (max-width: 1024px) {
    .dashboard-sidebar {
        transform: translateX(-100%);
    }

    .dashboard-sidebar.open {
        transform: translateX(0);
        box-shadow: 20px 0 50px rgba(0, 0, 0, 0.1);
    }

    .sidebar-overlay.active {
        opacity: 1;
        visibility: visible;
    }

    .dashboard-content {
        margin-left: 0 !important;
        padding: 1.5rem 2rem !important;
    }
}
`;

c = c.replace(regex, originalStyles.trim());
fs.writeFileSync('style.css', c);
console.log('Successfully restored original sidebar styles.');
