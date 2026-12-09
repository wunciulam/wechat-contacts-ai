import Button from './ui/Button';
import React from 'react';
import { Search as SearchGlyph, X } from 'lucide-react';
import Checkbox from './ui/Checkbox';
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
  /** 单行页面头部：左侧标题/计数，右侧操作与搜索，桌面 60px、手机 56px，不换行（样式见 index.css .page-header-single-row） */
  singleRow?: boolean;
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
  singleRow = false,
}) => {
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);
  React.useEffect(() => {
    if (!mobileShowSearch) setMobileSearchOpen(false);
  }, [mobileShowSearch]);
  return (
    <div className={singleRow ? `page-header-single-row${compactMobile ? ' page-header-compact-mobile' : ''} ${className}` : `${workbench ? 'followup-page-header' : 'p-5'} ${compactMobile ? 'page-header-compact-mobile' : ''} flex ${compactActions ? 'flex-row items-center' : 'flex-col sm:flex-row flex-wrap items-start sm:items-center'} justify-between gap-4 ${className}`}>
      <div className={`page-header-title flex items-center gap-3 ${compactMobile ? 'max-md:hidden' : ''}`}>
        {onSelectAll && (
          <label className="inline-flex items-center justify-center p-2 cursor-pointer">
            <Checkbox
              aria-label={allSelected ? "取消全选" : "选择全部"}
              checked={allSelected}
              onChange={onSelectAll}
            />
          </label>
        )}
        <div>
          <h2 className={singleRow ? "text-lg font-semibold text-gray-900 flex items-center gap-2" : "text-lg font-semibold text-gray-900 flex flex-wrap items-center gap-2"}>
            {singleRow ? <span className="page-header-single-row-title">{title}</span> : title}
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

      <div className={singleRow ? 'page-header-tools' : `page-header-tools flex flex-wrap items-center gap-3 ${compactActions?'w-auto':'w-full sm:w-auto'} ml-auto`}>
        {onSelectAll && compactMobile && mobileShowSelect && (
          <label className="page-header-mobile-select hidden max-sm:inline-flex items-center justify-center w-11 h-11 cursor-pointer">
            <Checkbox
              aria-label={allSelected ? "取消全选" : "选择全部"}
              checked={allSelected}
              onChange={onSelectAll}
            />
          </label>
        )}
        {actionButton && <div className="page-header-main-actions">{actionButton}</div>}
        {searchBox && <div className={`${singleRow || compactMobile ? 'page-header-search' : ''}${compactMobile ? ' max-sm:hidden' : ''}`}>{searchBox}</div>}
        {searchBox && compactMobile && mobileShowSearch && <IconButton className="page-header-search-toggle hidden max-sm:inline-flex" aria-label={mobileSearchOpen ? '关闭搜索' : '搜索'} aria-expanded={mobileSearchOpen} onClick={() => setMobileSearchOpen(open => !open)}>{mobileSearchOpen ? <X size={18}/> : <SearchGlyph size={18}/>}</IconButton>}
      </div>
      {searchBox && compactMobile && mobileShowSearch && mobileSearchOpen && <div className="page-header-mobile-search sm:hidden">{searchBox}</div>}
      {compactMobile && mobileActions && <MobileHeaderActions>{mobileActions}</MobileHeaderActions>}
    </div>
  );
};
