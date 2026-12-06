import Button from './ui/Button';
import React from 'react';
import { CheckSquare, Search as SearchGlyph, Square, X } from 'lucide-react';
import { IconButton } from './ui/Button';
import Tag from './ui/Tag';
import { MobileHeaderActions } from './MobileHeaderActions';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  count?: number;
  selectedCount?: number;
  allSelected?: boolean;
  onSelectAll?: () => void;
  actionButton?: React.ReactNode;
  searchBox?: React.ReactNode;
  className?: string;
  compactActions?: boolean;
  workbench?: boolean;
  compactMobile?: boolean;
  mobileShowSelect?: boolean;
  mobileShowSearch?: boolean;
  mobileLeading?: React.ReactNode;
  mobileActions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  count,
  selectedCount,
  allSelected = false,
  onSelectAll,
  actionButton,
  searchBox,
  className = '',
  workbench = false,
  compactActions = false,
  compactMobile = false,
  mobileShowSelect = true,
  mobileShowSearch = true,
  mobileLeading,
  mobileActions,
}) => {
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);
  React.useEffect(() => {
    if (!mobileShowSearch) setMobileSearchOpen(false);
  }, [mobileShowSearch]);
  return (
    <div className={`${workbench ? 'followup-page-header' : 'p-5'} ${compactMobile ? 'page-header-compact-mobile' : ''} flex ${compactActions ? 'flex-row items-center' : 'flex-col sm:flex-row flex-wrap items-start sm:items-center'} justify-between gap-4 ${className}`}>
      <div className={`page-header-title flex items-center gap-3 ${compactMobile ? 'max-md:hidden' : ''}`}>
        {onSelectAll && (
          <Button
            onClick={onSelectAll} aria-label={allSelected ? "取消全选" : "选择全部"}
            className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors" variant="plain"
          >
            {allSelected ? <CheckSquare size={20} className="text-gray-900" /> : <Square size={20} />}
          </Button>
        )}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 flex flex-wrap items-center gap-2">
            {title}
            {count !== undefined && (
              <Tag>共 {count}</Tag>
            )}
            {selectedCount !== undefined && selectedCount > 0 && (
              <span className="text-xs font-medium text-blue-700">已选：{selectedCount}</span>
            )}
          </h2>
          {subtitle && (
            <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>

      {compactMobile && mobileLeading && <div className="page-header-mobile-leading md:hidden">{mobileLeading}</div>}

      <div className={`page-header-tools flex flex-wrap items-center gap-3 ${compactActions?'w-auto':'w-full sm:w-auto'} ml-auto`}>
        {onSelectAll && compactMobile && mobileShowSelect && <IconButton className="page-header-mobile-select hidden max-sm:inline-flex" onClick={onSelectAll} aria-label={allSelected ? "取消全选" : "选择全部"}>{allSelected ? <CheckSquare size={20} /> : <Square size={20} />}</IconButton>}
        {actionButton && <div className="page-header-main-actions">{actionButton}</div>}
        {searchBox && <div className={compactMobile ? 'page-header-search max-sm:hidden' : ''}>{searchBox}</div>}
        {searchBox && compactMobile && mobileShowSearch && <IconButton className="page-header-search-toggle hidden max-sm:inline-flex" aria-label={mobileSearchOpen ? '关闭搜索' : '搜索'} aria-expanded={mobileSearchOpen} onClick={() => setMobileSearchOpen(open => !open)}>{mobileSearchOpen ? <X size={18}/> : <SearchGlyph size={18}/>}</IconButton>}
      </div>
      {searchBox && compactMobile && mobileShowSearch && mobileSearchOpen && <div className="page-header-mobile-search sm:hidden">{searchBox}</div>}
      {compactMobile && mobileActions && <MobileHeaderActions>{mobileActions}</MobileHeaderActions>}
    </div>
  );
};
